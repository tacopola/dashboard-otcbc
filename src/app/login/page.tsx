import Image from "next/image";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/");

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-5">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-primary px-12 py-12 text-primary-foreground lg:col-span-2 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
        />
        <div className="relative inline-block rounded-md bg-white px-4 py-3">
          <Image
            src="/ong-teng-logo.png"
            alt="Ong Teng Chong Building Contractor"
            width={220}
            height={44}
            className="h-10 w-auto"
            priority
          />
        </div>

        <div className="relative max-w-sm">
          <p className="font-display text-3xl font-bold leading-tight">
            OTCBC transforms the Ordinary to Extra-Ordinary
          </p>
          <p className="mt-4 text-sm leading-relaxed text-primary-foreground/75">
            OTCBC is a recognized and respected engineering and construction
            company within the building community and our clients. We are
            committed to safety, quality and excellence. We combine the
            strengths of our resources, capabilities, experiences and
            know-how to build all sizes and project complexities.
          </p>
        </div>

        <p className="relative text-xs text-primary-foreground/60">
          Internal use only · Contact HR for access issues
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center px-6 py-12 lg:col-span-3">
        <div className="w-full max-w-sm space-y-6">
          <div className="lg:hidden">
            <Image
              src="/ong-teng-logo.png"
              alt="Ong Teng Chong Building Contractor"
              width={200}
              height={36}
              className="h-9 w-auto"
              priority
            />
          </div>
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
