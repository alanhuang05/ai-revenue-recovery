import Link from "next/link";
import { buttonClass } from "@/components/styles";
export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 py-20">
      <h1 className="page-title">That page does not exist</h1>
      <p className="mt-2 mb-6 text-muted">The project or record may have been deleted.</p>
      <Link className={buttonClass()} href="/dashboard">Go to the dashboard</Link>
    </main>
  );
}
