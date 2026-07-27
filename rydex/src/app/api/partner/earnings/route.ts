
import { auth } from "@/auth";
import dbConnect from "@/lib/db";
import Booking from "@/models/booking.model";


export async function GET() {
  await dbConnect();

  const session = await auth();
  const driverId = session?.user?.id;

  if (!driverId) {
    return Response.json({ earnings: [] });
  }

  const bookings = await Booking.find({
    driver: driverId,
    paymentStatus: "paid",
  }).sort({ createdAt: 1 });

  const earningsMap: Record<string, { label: string; earnings: number }> = {};

  bookings.forEach((booking) => {
    const d = new Date(booking.createdAt);
    // sortable, year-aware key in IST so rides on the same day-of-month
    // in different years don't collapse into one bucket
    const key = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const label = d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      timeZone: "Asia/Kolkata",
    });

    if (!earningsMap[key]) {
      earningsMap[key] = { label, earnings: 0 };
    }

    earningsMap[key].earnings += booking.partnerAmount || 0;
  });

  const earnings = Object.keys(earningsMap)
    .sort()
    .map((key) => ({
      date: earningsMap[key].label,
      earnings: earningsMap[key].earnings,
    }));

  return Response.json({
    earnings,
  });
}