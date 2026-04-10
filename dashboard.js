import { useState, useEffect } from "react"

const API = "http://localhost:3000"

//  MASCOT 
function Mascot({ alert }) {
    return (
        <div style={{
            display: "flex", flexDirection: "column",
            alignItems: "center", gap: 4
        }}>
            <div style={{ fontSize: 64, filter: alert ? "grayscale(0)" : "none" }}>
                {alert ? "🚨" : "🧑‍🚒"}
            </div>
            <span style={{
                fontSize: 11, fontWeight: 600,
                color: alert ? "#ef4444" : "#6b7280",
                letterSpacing: 1
            }}>
                {alert ? "THREAT DETECTED" : "GUARDING"}
            </span>
        </div>
    )
}

// SCORE BADGE 
function ScoreBadge({ score }) {
    const color = score < 0.3 ? "#22c55e" : score < 0.7 ? "#f59e0b" : "#ef4444"
    const label = score < 0.3 ? "SAFE" : score < 0.7 ? "RISKY" : "DANGER"
    return (
        <span style={{
            background: color, color: "#fff",
            padding: "2px 10px", borderRadius: 99,
            fontSize: 11, fontWeight: 700
        }}>
            {label} {score.toFixed(2)}
        </span>
    )
}

//  MAIN DASHBOARD 
export default function Dashboard() {
    const [logs, setLogs] = useState([])
    const [policy, setPolicy] = useState(null)
    const [status, setStatus] = useState(null)
    const [revoked, setRevoked] = useState(false)
    const [policyInput, setPolicyInput] = useState({})

    const agentId = "agent-001"

    // Poll logs and status every 3 seconds
    useEffect(() => {
        const tick = async () => {
            try {
                const [logsRes, statusRes, policyRes] = await Promise.all([
                    fetch(`${API}/logs`),
                    fetch(`${API}/status`),
                    fetch(`${API}/policy/${agentId}`)
                ])
                const logsData = await logsRes.json()
                const statusData = await statusRes.json()
                const policyData = await policyRes.json()
                setLogs(logsData)
                setStatus(statusData)
                setPolicy(policyData)
                setPolicyInput(policyData)
                setRevoked(statusData.revokedAgents.includes(agentId))
            } catch (e) { }
        }
        tick()
        const interval = setInterval(tick, 3000)
        return () => clearInterval(interval)
    }, [])

    const handleRevoke = async () => {
        if (revoked) {
            await fetch(`${API}/revoke/${agentId}`, { method: "DELETE" })
        } else {
            await fetch(`${API}/revoke/${agentId}`, { method: "POST" })
        }
        setRevoked(!revoked)
    }

    const handlePolicySave = async () => {
        await fetch(`${API}/policy/${agentId}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                max_trade: Number(policyInput.max_trade),
                auto_reject_above: Number(policyInput.auto_reject_above)
            })
        })
    }

    const hasAlert = logs[0]?.decision === "rejected"
    const approved = logs.filter(l => l.decision === "approved").length
    const rejected = logs.filter(l => l.decision === "rejected").length

    return (
        <div style={{
            minHeight: "100vh", background: "#0f172a",
            color: "#e2e8f0", fontFamily: "system-ui, sans-serif",
            padding: 24
        }}>

            {/* ── HEADER ── */}
            <div style={{
                display: "flex", alignItems: "center",
                justifyContent: "space-between", marginBottom: 32
            }}>
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                    <Mascot alert={hasAlert} />
                    <div>
                        <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>
                            AgentGuard
                        </h1>
                        <p style={{ margin: 0, fontSize: 13, color: "#94a3b8" }}>
                            Trust Layer for Agentic Payments on Stellar
                        </p>
                    </div>
                </div>
                <div style={{
                    display: "flex", gap: 16, alignItems: "center"
                }}>
                    <div style={{ textAlign: "center" }}>
                        <div style={{ fontSize: 22, fontWeight: 700, color: "#22c55e" }}>
                            {approved}
                        </div>
                        <div style={{ fontSize: 11, color: "#94a3b8" }}>APPROVED</div>
                    </div>
                    <div style={{ textAlign: "center" }}>
                        <div style={{ fontSize: 22, fontWeight: 700, color: "#ef4444" }}>
                            {rejected}
                        </div>
                        <div style={{ fontSize: 11, color: "#94a3b8" }}>BLOCKED</div>
                    </div>
                </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 24 }}>

                {/* ── LEFT: ACTIVITY FEED ── */}
                <div>
                    <h2 style={{
                        fontSize: 14, fontWeight: 600,
                        color: "#94a3b8", marginBottom: 12, letterSpacing: 1
                    }}>
                        LIVE ACTIVITY
                    </h2>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {logs.length === 0 && (
                            <div style={{
                                padding: 24, textAlign: "center",
                                color: "#475569", border: "1px dashed #1e293b",
                                borderRadius: 8
                            }}>
                                Waiting for agent activity...
                            </div>
                        )}
                        {logs.map(log => (
                            <div key={log.id} style={{
                                background: "#1e293b", borderRadius: 8,
                                padding: "12px 16px",
                                borderLeft: `3px solid ${log.decision === "approved" ? "#22c55e" : "#ef4444"}`
                            }}>
                                <div style={{
                                    display: "flex", justifyContent: "space-between",
                                    alignItems: "center", marginBottom: 6
                                }}>
                                    <span style={{ fontSize: 13, fontWeight: 600 }}>
                                        {log.intent.action?.toUpperCase()} —{" "}
                                        {log.intent.amount} {log.intent.asset_in}
                                        {log.intent.asset_out ? ` → ${log.intent.asset_out}` : ""}
                                    </span>
                                    <ScoreBadge score={log.score} />
                                </div>
                                {log.reasons.length > 0 && (
                                    <div style={{ fontSize: 12, color: "#f59e0b", marginBottom: 4 }}>
                                        ⚠ {log.reasons.join(" · ")}
                                    </div>
                                )}
                                <div style={{ fontSize: 11, color: "#475569" }}>
                                    {new Date(log.timestamp).toLocaleTimeString()} ·{" "}
                                    Agent: {log.intent.agent_id} ·{" "}
                                    Confidence: {(log.intent.confidence * 100).toFixed(0)}%
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* ── RIGHT: CONTROLS ── */}
                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

                    {/* Kill Switch */}
                    <div style={{
                        background: "#1e293b", borderRadius: 8, padding: 16
                    }}>
                        <h2 style={{
                            fontSize: 14, fontWeight: 600,
                            color: "#94a3b8", marginBottom: 12, letterSpacing: 1
                        }}>
                            KILL SWITCH
                        </h2>
                        <div style={{ fontSize: 12, color: "#64748b", marginBottom: 12 }}>
                            Agent: <strong style={{ color: "#e2e8f0" }}>{agentId}</strong>
                            <br />
                            Status:{" "}
                            <strong style={{ color: revoked ? "#ef4444" : "#22c55e" }}>
                                {revoked ? "REVOKED" : "ACTIVE"}
                            </strong>
                        </div>
                        <button
                            onClick={handleRevoke}
                            style={{
                                width: "100%", padding: "10px 0",
                                background: revoked ? "#166534" : "#7f1d1d",
                                color: "#fff", border: "none",
                                borderRadius: 6, cursor: "pointer",
                                fontWeight: 700, fontSize: 13,
                                letterSpacing: 1
                            }}
                        >
                            {revoked ? "🟢 REINSTATE AGENT" : "🛑 REVOKE AGENT"}
                        </button>
                    </div>

                    {/* Policy Editor */}
                    {policy && (
                        <div style={{
                            background: "#1e293b", borderRadius: 8, padding: 16
                        }}>
                            <h2 style={{
                                fontSize: 14, fontWeight: 600,
                                color: "#94a3b8", marginBottom: 12, letterSpacing: 1
                            }}>
                                POLICY
                            </h2>
                            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                <label style={{ fontSize: 12, color: "#64748b" }}>
                                    Max trade size (USDC)
                                    <input
                                        type="number"
                                        value={policyInput.max_trade || ""}
                                        onChange={e => setPolicyInput({
                                            ...policyInput, max_trade: e.target.value
                                        })}
                                        style={{
                                            display: "block", width: "100%", marginTop: 4,
                                            background: "#0f172a", border: "1px solid #334155",
                                            borderRadius: 4, padding: "6px 8px",
                                            color: "#e2e8f0", fontSize: 13
                                        }}
                                    />
                                </label>
                                <label style={{ fontSize: 12, color: "#64748b" }}>
                                    Auto-reject above score (0–1)
                                    <input
                                        type="number" step="0.05" min="0" max="1"
                                        value={policyInput.auto_reject_above || ""}
                                        onChange={e => setPolicyInput({
                                            ...policyInput, auto_reject_above: e.target.value
                                        })}
                                        style={{
                                            display: "block", width: "100%", marginTop: 4,
                                            background: "#0f172a", border: "1px solid #334155",
                                            borderRadius: 4, padding: "6px 8px",
                                            color: "#e2e8f0", fontSize: 13
                                        }}
                                    />
                                </label>
                                <button
                                    onClick={handlePolicySave}
                                    style={{
                                        padding: "8px 0", background: "#1d4ed8",
                                        color: "#fff", border: "none", borderRadius: 6,
                                        cursor: "pointer", fontWeight: 600, fontSize: 13
                                    }}
                                >
                                    Save Policy
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Allowed Assets */}
                    {policy && (
                        <div style={{
                            background: "#1e293b", borderRadius: 8, padding: 16
                        }}>
                            <h2 style={{
                                fontSize: 14, fontWeight: 600,
                                color: "#94a3b8", marginBottom: 8, letterSpacing: 1
                            }}>
                                ALLOWED ASSETS
                            </h2>
                            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                {policy.allowed_assets?.map(a => (
                                    <span key={a} style={{
                                        background: "#0f172a", border: "1px solid #334155",
                                        borderRadius: 99, padding: "2px 10px",
                                        fontSize: 12, color: "#7dd3fc"
                                    }}>{a}</span>
                                ))}
                            </div>
                        </div>
                    )}

                </div>
            </div>
        </div>
    )
}