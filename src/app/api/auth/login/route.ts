import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";

import { col, ensureIndexes, hasMongo, type UserDoc } from "@/lib/mongo";
import { sessionCookie, signSession } from "@/lib/session";

// POST /api/auth/login — body { email, password }. Signs in, or creates the
// account on first use (single-step sign-in-or-create, no email sent).
export async function POST(req: Request) {
  if (!hasMongo() || !process.env.AUTH_SECRET) {
    return NextResponse.json(
      { error: "Auth isn't configured (MONGODB_URI / AUTH_SECRET)." },
      { status: 500 }
    );
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 }
    );
  }
  if (password.length > 200) {
    return NextResponse.json({ error: "Password is too long." }, { status: 400 });
  }

  try {
    await ensureIndexes();
    const users = await col<UserDoc>("users");
    let user = await users.findOne({ email });

    if (user) {
      const ok = await bcrypt.compare(password, user.passwordHash);
      if (!ok) {
        return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
      }
    } else {
      user = {
        _id: randomUUID(),
        email,
        passwordHash: await bcrypt.hash(password, 10),
        createdAt: new Date(),
      };
      try {
        await users.insertOne(user);
      } catch {
        // Lost a race with a concurrent signup for the same email.
        return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
      }
    }

    const token = await signSession(user._id, user.email);
    const res = NextResponse.json({ user: { id: user._id, email: user.email } });
    res.headers.set("Set-Cookie", sessionCookie(token));
    return res;
  } catch (err) {
    console.error("[auth/login]", err);
    return NextResponse.json({ error: "Could not sign in. Try again." }, { status: 500 });
  }
}
