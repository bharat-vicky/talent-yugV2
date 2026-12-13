import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { HttpError } from "@/lib/http";

// Company authority is separate from customer workspace roles. Creating a
// Pahchaan workspace must never grant the ability to issue TalentYug records.
export async function certificateAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session.user.emailVerified)
    throw new HttpError("Sign in to manage certificates.", 401);
  if (session.user.email?.trim().toLowerCase() !== "bharatvicky90@gmail.com")
    throw new HttpError(
      "Only the TalentYug certificate administrator can access this area.",
      403,
    );
  return session.user;
}
