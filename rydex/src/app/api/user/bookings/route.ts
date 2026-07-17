import { NextResponse } from "next/server";
import connectDb from "@/lib/db";
import { auth } from "@/auth";

import Booking from "@/models/booking.model";


export async function GET(req: Request) {
  try {
    // 1️⃣ Connect DB
    await connectDb();

    // 2️⃣ Auth Check
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    // 3️⃣ Pagination (hard-capped so history size can't blow up memory)
    const { searchParams } = new URL(req.url);
    const page = Math.max(parseInt(searchParams.get("page") || "1", 10) || 1, 1);
    const limit = Math.min(
      Math.max(parseInt(searchParams.get("limit") || "20", 10) || 20, 1),
      50
    );

    // 4️⃣ Fetch Data
    const bookings = await Booking.find({
      user: session.user.id,
    })
      .populate({
        path: "vehicle",
        select: "vehicleModel imageUrl type",
      })
      .populate({
        path: "driver",
        select: "name",
      })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(); // ⚡ performance boost

    // 5️⃣ Empty Check (Optional)
    if (!bookings || bookings.length === 0) {
      return NextResponse.json(
        { success: true, bookings: [], page, limit, message: "No bookings found" },
        { status: 200 }
      );
    }

    // 6️⃣ Success Response
    return NextResponse.json(
      { success: true, bookings, page, limit },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("USER BOOKINGS API ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Something went wrong",
        error: error.message,
      },
      { status: 500 }
    );
  }
}