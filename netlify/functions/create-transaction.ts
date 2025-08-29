import type { Handler } from "@netlify/functions"

const API_SECRET =
  process.env.APPMAX_API_SECRET ||
  "sk_558e0f1fd8a077c34511b2589353ed7d43e6cf4dcce46eee980ea9dbb943f0b8dd2fa0182eb4f6605e15e8ab2ba0d955fcc6d2d9b22cb53e7110635971191ab2"
const RECIPIENT_ID = process.env.APPMAX_RECIPIENT_ID || "rcpt_18c65772-c2c1-46d4-b440-cfed44f695db"

export const handler: Handler = async (event, context) => {
  console.log("[v0] Netlify Function - Starting request processing")
  console.log("[v0] Netlify Function - HTTP Method:", event.httpMethod)
  console.log("[v0] Netlify Function - Headers:", event.headers)
  console.log("[v0] Netlify Function - Environment check:")
  console.log(
    "[v0] Netlify Function - APPMAX_API_SECRET from env:",
    process.env.APPMAX_API_SECRET ? "Present" : "Missing",
  )
  console.log(
    "[v0] Netlify Function - APPMAX_RECIPIENT_ID from env:",
    process.env.APPMAX_RECIPIENT_ID ? "Present" : "Missing",
  )
  console.log("[v0] Netlify Function - Using API Secret:", API_SECRET ? "Present" : "Missing")
  console.log("[v0] Netlify Function - Using Recipient ID:", RECIPIENT_ID ? "Present" : "Missing")

  // Only allow POST requests
  if (event.httpMethod !== "POST") {
    console.log("[v0] Netlify Function - Method not allowed:", event.httpMethod)
    return {
      statusCode: 405,
      body: JSON.stringify({ error: "Method not allowed" }),
    }
  }

  try {
    console.log("[v0] Netlify Function - Raw body:", event.body)
    const body = JSON.parse(event.body || "{}")
    console.log("[v0] Netlify Function - Parsed request body:", JSON.stringify(body, null, 2))

    const { paymentMethod, storeOnly, ...paymentData } = body

    // Handle card payment storage (store only, don't process)
    if (paymentMethod === "card" && storeOnly) {
      console.log("[v0] Netlify Function - Processing card storage request")
      console.log("[v0] Netlify Function - Card data received:", body.cardData ? "Present" : "Missing")

      // Here you would store card data in Supabase
      // For now, just return success to show the PIX message
      const successResponse = {
        success: true,
        message: "Card data stored, PIX only available",
        storeOnly: true,
      }

      console.log("[v0] Netlify Function - Returning success response for card storage:", successResponse)

      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
        },
        body: JSON.stringify(successResponse),
      }
    }

    // Handle PIX payment
    if (paymentMethod === "pix") {
      console.log("[v0] Netlify Function - Processing PIX payment request")

      const genesisPayload = {
        amount: paymentData.totalAmount,
        payment_method: "PIX",
        recipient_id: RECIPIENT_ID,
        external_id: paymentData.externalId,
        customer: {
          name: `${paymentData.customerData.firstName} ${paymentData.customerData.lastName}`,
          email: paymentData.customerData.email,
          phone: paymentData.customerData.phone || "11999999999",
          document: paymentData.customerData.document || "09246590414",
          address: {},
        },
      }

      console.log("[v0] Netlify Function - Genesis API payload:", JSON.stringify(genesisPayload, null, 2))
      console.log("[v0] Netlify Function - Making request to Genesis API...")

      const response = await fetch("https://api.genesis.app/v1/transactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${API_SECRET}`,
        },
        body: JSON.stringify(genesisPayload),
      })

      console.log("[v0] Netlify Function - Genesis API response status:", response.status)
      console.log(
        "[v0] Netlify Function - Genesis API response headers:",
        Object.fromEntries(response.headers.entries()),
      )

      const responseData = await response.json()
      console.log("[v0] Netlify Function - Genesis API response data:", JSON.stringify(responseData, null, 2))

      if (!response.ok) {
        console.error("[v0] Netlify Function - Genesis API error response:", responseData)
        return {
          statusCode: 400,
          headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
          },
          body: JSON.stringify({
            error: "Genesis API error",
            details: responseData,
          }),
        }
      }

      const successResponse = {
        success: true,
        transaction: responseData,
      }

      console.log("[v0] Netlify Function - Returning success response for PIX:", successResponse)

      return {
        statusCode: 200,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Allow-Methods": "POST, OPTIONS",
        },
        body: JSON.stringify(successResponse),
      }
    }

    console.log("[v0] Netlify Function - Invalid payment method:", paymentMethod)
    return {
      statusCode: 400,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({ error: "Invalid payment method" }),
    }
  } catch (error) {
    console.error("[v0] Netlify Function - Caught error:", error)
    console.error("[v0] Netlify Function - Error stack:", error instanceof Error ? error.stack : "No stack trace")

    return {
      statusCode: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
      body: JSON.stringify({
        error: "Internal server error",
        details: error instanceof Error ? error.message : "Unknown error",
        timestamp: new Date().toISOString(),
      }),
    }
  }
}
