import connectDb from "@/lib/db"
import Booking from "@/models/booking.model"
import crypto from "crypto"
import { auth } from "@/auth"



export async function POST(req: Request) {

  try {
    const session = await auth()
    if (!session?.user) {
      return Response.json({ success: false, message: "Unauthorized" }, { status: 401 })
    }

    await connectDb()

    const {
      bookingId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    } = await req.json()

    const booking = await Booking.findById(bookingId)

    if (!booking) {
      return Response.json({ success: false, message: "Booking not found" }, { status: 404 })
    }

    if (booking.user.toString() !== session.user.id) {
      return Response.json({ success: false, message: "Forbidden" }, { status: 403 })
    }

    // already verified, don't run the split again
    if (booking.paymentStatus === "paid") {
      return Response.json({
        success: true,
        adminCommission: booking.adminCommission,
        partnerAmount: booking.partnerAmount
      })
    }

    // The signature must belong to the order we created for THIS booking.
    // Without this, a valid signature from the user's own cheaper booking
    // could be replayed here to mark an expensive booking as paid.
    if (!booking.razorpayOrderId || booking.razorpayOrderId !== razorpay_order_id) {
      return Response.json({ success: false, message: "Order does not match booking" }, { status: 400 })
    }

    const body = razorpay_order_id + "|" + razorpay_payment_id

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update(body)
      .digest("hex")

    if (expectedSignature !== razorpay_signature) {
      return Response.json({ success: false, message: "Invalid signature" }, { status: 400 })
    }

    /* SPLIT CALCULATION */

    const adminCommission = booking.fare * 0.10
    const partnerAmount = booking.fare - adminCommission

    booking.paymentStatus = "paid"
    booking.status = "confirmed"

    booking.adminCommission = adminCommission
    booking.partnerAmount = partnerAmount
    booking.razorpayPaymentId = razorpay_payment_id

    await booking.save()

    return Response.json({
      success: true,
      adminCommission,
      partnerAmount
    })
  } catch (error) {
    console.error("Payment verify error:", error)
    return Response.json({ success: false, message: "Payment verification failed" }, { status: 500 })
  }
}
