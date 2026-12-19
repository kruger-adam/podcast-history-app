import { createServerClient, createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function PUT(request: Request) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { episode_uuid, hidden } = await request.json();
  if (!episode_uuid || typeof hidden !== "boolean") {
    return NextResponse.json({ error: "episode_uuid and hidden required" }, { status: 400 });
  }

  const { error } = await createServiceClient()
    .from("episodes")
    .update({ hidden })
    .eq("user_id", user.id)
    .eq("episode_uuid", episode_uuid);

  if (error) {
    return NextResponse.json({ error: "Failed to update episode" }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
