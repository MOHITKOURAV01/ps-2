import { NextResponse } from "next/server"
import razorpay from "@/lib/razorpay"
import connectDb from "@/lib/db"
import Booking from "@/models/booking.model"
import { auth } from "@/auth"



export async function POST(req: Request) {

  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    await connectDb()

    const { bookingId } = await req.json()

    if (!bookingId) {
      return NextResponse.json({ error: "bookingId is required" }, { status: 400 })
    }

    const booking = await Booking.findById(bookingId)

    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 })
    }

    if (booking.user.toString() !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const order = await razorpay.orders.create({
      amount: Math.round(booking.fare * 100),
      currency: "INR",
      receipt: booking._id.toString(),
    })

    booking.status = "awaiting_payment"
    await booking.save()

    return NextResponse.json({
      orderId: order.id,
      amount: order.amount
    })
  } catch (error) {
    console.error("Payment create error:", error)
    return NextResponse.json({ error: "Failed to create payment order" }, { status: 500 })
  }
}
