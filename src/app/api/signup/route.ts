import { NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(req: Request) {
  const { email, password } = await req.json();

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  const admin = getSupabaseAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Server auth isn't configured. Add SUPABASE_SERVICE_ROLE_KEY." },
      { status: 500 }
    );
  }

  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (error) {
    const alreadyExists = /already.*regist|already.*exist/i.test(error.message);

    if (alreadyExists) {
      const target = email.toLowerCase();
      let userId: string | null = null;

      for (let page = 1; page <= 20 && !userId; page++) {
        const { data, error: listError } = await admin.auth.admin.listUsers({
          page,
          perPage: 1000,
        });
        if (listError) break;
        const match = data.users.find(
          (u) => u.email?.toLowerCase() === target
        );
        if (match) userId = match.id;
        if (data.users.length < 1000) break;
      }

      if (userId) {
        const { error: updateError } = await admin.auth.admin.updateUserById(
          userId,
          { password, email_confirm: true }
        );
        if (!updateError) {
          return NextResponse.json({ ok: true });
        }
      }
    }

    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
