require("dotenv").config()
const { x402HTTPClient } = require("@x402/core/client")
const { createEd25519Signer, STELLAR_TESTNET_CAIP2 } = require("@x402/stellar")
const { ExactStellarScheme } = require("@x402/stellar/exact/client")

const AGENT_ID = "agent-001"
const TRUST_LAYER = "http://localhost:3000"
const MOCK_SERVICE = "http://localhost:3001"

async function runAgent() {
    const signer = createEd25519Signer(
        process.env.STELLAR_SECRET_KEY,
        STELLAR_TESTNET_CAIP2
    )

    const scheme = new ExactStellarScheme(signer)

    // x402HTTPClient — correct class, correct method
    const client = new x402HTTPClient()

    // register() is on x402Client not x402HTTPClient
    // x402HTTPClient handles the HTTP 402 flow directly
    // We need to wrap fetch manually using handlePaymentRequired
    async function x402Fetch(url, options = {}) {
        const res = await fetch(url, options)
        if (res.status !== 402) return res

        // Got a 402 — lets the client handle payment and retry
        const paymentResponse = await client.handlePaymentRequired(
            res,
            async (paymentHeader) => {
                // Re-do the request with payment header attached
                return fetch(url, {
                    ...options,
                    headers: {
                        ...(options.headers || {}),
                        "X-PAYMENT": paymentHeader
                    }
                })
            },
            scheme
        )
        return paymentResponse
    }

    console.log("AgentGuard Demo Agent starting...")
    console.log("Wallet:", process.env.STELLAR_PUBLIC_KEY)
    console.log("Network: Stellar testnet\n")

    let cycle = 0

    while (true) {
        cycle++
        console.log(`\n── Cycle ${cycle} ──────────────────────────`)

        try {
            // Pay for market data
            console.log("→ Fetching market data (x402)...")
            const marketRes = await x402Fetch(`${MOCK_SERVICE}/market-data`)
            const market = await marketRes.json()
            console.log(`← ${market.pair} | Price: ${market.price} | Momentum: ${market.momentum}`)

            // Pay for risk signal
            console.log("→ Fetching risk signal (x402)...")
            const riskRes = await x402Fetch(`${MOCK_SERVICE}/risk-signal`)
            const riskSignal = await riskRes.json()
            console.log(`← Volatility: ${riskSignal.volatility} | Confidence: ${riskSignal.confidence}`)

            // Form intent
            const amount = Math.floor(Math.random() * 500) + 50
            const intent = {
                agent_id: AGENT_ID,
                action: "swap",
                asset_in: "USDC",
                asset_out: "XLM",
                amount,
                reason: `Momentum: ${market.momentum}. Volume: ${market.volume_24h}. ` +
                    `Whale activity: ${market.whale_activity}. ` +
                    `Volatility: ${riskSignal.volatility}.`,
                confidence: riskSignal.confidence
            }
            console.log(`→ Intent: swap ${amount} USDC → XLM`)

            // Submit to Trust Layer (x402 protected)
            console.log("→ Submitting to Trust Layer (x402)...")
            const validateRes = await x402Fetch(`${TRUST_LAYER}/validate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(intent)
            })

            const decision = await validateRes.json()

            if (decision.approved) {
                console.log(`APPROVED | score: ${decision.score}`)
                console.log("→ Forwarding to Soroban contract (Engineer 1)...")
                // Engineer 1 contract call goes here
            } else {
                console.log(`REJECTED | score: ${decision.score}`)
                console.log("   Reasons:", decision.reasons.join(" | "))
            }

        } catch (err) {
            if (err.message?.includes("revoked")) {
                console.log("\nKILL SWITCH — Agent stopped by owner.")
                process.exit(0)
            }
            console.error("Error:", err.message)
        }

        console.log("Next cycle in 10s...")
        await new Promise(r => setTimeout(r, 10000))
    }
}

runAgent()