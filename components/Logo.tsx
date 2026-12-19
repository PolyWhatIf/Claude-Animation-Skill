import Link from "next/link";

export function Logo({ brand }: { brand: string }) {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label={`${brand} home`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-violet to-brand-coral font-display text-lg font-extrabold text-white shadow-lg shadow-brand-violet/30 transition group-hover:rotate-6">
        ▶
      </span>
      <span className="font-display text-lg font-extrabold tracking-tight text-white">{brand}</span>
    </Link>
  );
}
