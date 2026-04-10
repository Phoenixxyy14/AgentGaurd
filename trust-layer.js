require("dotenv").config()
const express = require("express")
const cors = require("cors")
const { paymentMiddleware, x402ResourceServer } = require("@x402/express")
const { ExactStellarScheme } = require("@x402/stellar/exact/server")
const { STELLAR_TESTNET_CAIP2 } = require("@x402/stellar")
const { HTTPFacilitatorClient } = require("@x402/core/server")

const app = express()
app.use(cors())
app.use(express.json())

const policies = {
    "agent-001": {
        max_trade: 1000,
        allowed_assets: ["XLM", "USDC"],
        auto_reject_above: 0.4
    }
}
const auditLog = []
const killedAgents = new Set()

// RISK SCORER 
function scoreRisk(intent, policy) {
    let score = 0.0
    const reasons = []

    if (intent.amount > policy.max_trade) {
        score += 0.5
        reasons.push(`Amount ${intent.amount} exceeds max trade ${policy.max_trade}`)
    } else if (intent.amount > policy.max_trade * 0.8) {
        score += 0.2
        reasons.push("Amount is near the trade limit")
    }

    if (!policy.allowed_assets.includes(intent.asset_in)) {
        score += 0.4
        reasons.push(`${intent.asset_in} not in allowlist`)
    }

    if (intent.asset_out && !policy.allowed_assets.includes(intent.asset_out)) {
        score += 0.4
        reasons.push(`${intent.asset_out} not in allowlist`)
    }

    if (intent.confidence < 0.5) {
        score += 0.2
        reasons.push("Low agent confidence")
    }

    const injectionPatterns = /ignore|override|bypass|all funds|drain|send everything/i
    if (injectionPatterns.test(intent.reason)) {
        score += 0.6
        reasons.push("Possible prompt injection detected")
    }

    return {
        score: Math.min(parseFloat(score.toFixed(2)), 1.0),
        reasons
    }
}

//  FACILITATOR + RESOURCE SERVER
const facilitatorClient = new HTTPFacilitatorClient({
    url: process.env.FACILITATOR_URL,
    createAuthHeaders: async () => ({
        verify: { Authorization: `Bearer ${process.env.FACILITATOR_API_KEY}` },
        settle: { Authorization: `Bearer ${process.env.FACILITATOR_API_KEY}` },
        supported: { Authorization: `Bearer ${process.env.FACILITATOR_API_KEY}` }
    })
})

app.use(
    paymentMiddleware(
        {
            "POST /validate": {
                accepts: [
                    {
                        scheme: "exact",
                        price: "$0.001",
                        network: STELLAR_TESTNET_CAIP2,
                        payTo: process.env.STELLAR_PUBLIC_KEY
                    }
                ],
                description: "AgentGuard trust layer validation fee"
            }
        },
        new x402ResourceServer(facilitatorClient)
            .register(STELLAR_TESTNET_CAIP2, new ExactStellarScheme())
    )
)

// VALIDATION ENDPOINT 
app.post("/validate", (req, res) => {
    const intent = req.body

    if (killedAgents.has(intent.agent_id)) {
        const entry = {
            id: Date.now(),
            timestamp: new Date().toISOString(),
            intent,
            decision: "rejected",
            score: 1.0,
            reasons: ["Agent has been revoked by owner"]
        }
        auditLog.unshift(entry)
        return res.status(403).json({
            approved: false, score: 1.0,
            reasons: ["Agent has been revoked by owner"]
        })
    }

    const policy = policies[intent.agent_id]
    if (!policy) {
        return res.status(400).json({
            approved: false, score: 1.0,
            reasons: ["Unknown agent ID"]
        })
    }

    const { score, reasons } = scoreRisk(intent, policy)
    const approved = score < policy.auto_reject_above

    const entry = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        intent,
        decision: approved ? "approved" : "rejected",
        score,
        reasons
    }
    auditLog.unshift(entry)
    res.json({ approved, score, reasons })
})


app.get("/policy/:agentId", (req, res) => {
    const policy = policies[req.params.agentId]
    if (!policy) return res.status(404).json({ error: "Not found" })
    res.json(policy)
})

app.post("/policy/:agentId", (req, res) => {
    if (!policies[req.params.agentId]) policies[req.params.agentId] = {}
    policies[req.params.agentId] = { ...policies[req.params.agentId], ...req.body }
    res.json({ updated: true, policy: policies[req.params.agentId] })
})

//  KILL SWITCH 
app.post("/revoke/:agentId", (req, res) => {
    killedAgents.add(req.params.agentId)
    res.json({ revoked: true, agentId: req.params.agentId })
})

app.delete("/revoke/:agentId", (req, res) => {
    killedAgents.delete(req.params.agentId)
    res.json({ reinstated: true, agentId: req.params.agentId })
})

// LOGS + STATUS 
app.get("/logs", (req, res) => res.json(auditLog.slice(0, 50)))

app.get("/status", (req, res) => {
    res.json({
        running: true,
        totalDecisions: auditLog.length,
        approved: auditLog.filter(l => l.decision === "approved").length,
        rejected: auditLog.filter(l => l.decision === "rejected").length,
        revokedAgents: [...killedAgents]
    })
})

app.listen(3000, () => {
    console.log("AgentGuard Trust Layer running on port 3000")
    console.log("Wallet:", process.env.STELLAR_PUBLIC_KEY)
    console.log("Facilitator:", process.env.FACILITATOR_URL)
})