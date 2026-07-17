import { NextResponse } from "next/server";

import { auth } from "@/auth";
import connectDB from "@/lib/db";
import User from "@/models/user.model";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.role !== "admin") {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  await connectDB();

  const vendors = await User.find({
    role: "vendor",
    videoKycStatus: { $in: ["pending", "in_progress"]},
  });

  return NextResponse.json(vendors);
}
