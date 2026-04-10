require("dotenv").config()
const express = require("express")
const { paymentMiddlewareFromConfig } = require("@x402/express")
const { ExactStellarScheme } = require("@x402/stellar/exact/server")
const { USDC_TESTNET_ADDRESS, STELLAR_TESTNET_CAIP2 } = require("@x402/stellar")

const app = express()
app.use(express.json())

// Wire up facilitator client pointing at OpenZeppelin Stellar facilitator
const { HTTPFacilitatorClient } = require("@x402/core/server")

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
            "GET /market-data": {
                accepts: [
                    {
                        scheme: "exact",
                        price: "$0.001",
                        network: STELLAR_TESTNET_CAIP2,
                        payTo: process.env.STELLAR_PUBLIC_KEY
                    }
                ],
                description: "XLM/USDC market data feed"
            },
            "GET /risk-signal": {
                accepts: [
                    {
                        scheme: "exact",
                        price: "$0.001",
                        network: STELLAR_TESTNET_CAIP2,
                        payTo: process.env.STELLAR_PUBLIC_KEY
                    }
                ],
                description: "Risk signal feed"
            }
        },
        new x402ResourceServer(facilitatorClient)
            .register(STELLAR_TESTNET_CAIP2, new ExactStellarScheme())
    )
)


app.get("/market-data", (req, res) => {
    res.json({
        pair: "XLM/USDC",
        price: 0.112,
        volume_24h: 4200000,
        momentum: "bullish",
        whale_activity: true,
        timestamp: Date.now()
    })
})

app.get("/risk-signal", (req, res) => {
    res.json({
        volatility: "medium",
        recommended_max_trade: 400,
        confidence: 0.78,
        timestamp: Date.now()
    })
})

app.listen(3001, () => {
    console.log("Mock paid service running on port 3001")
    console.log("Facilitator:", process.env.FACILITATOR_URL)
})