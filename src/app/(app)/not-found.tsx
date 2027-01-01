import Link from "next/link";
export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 py-20">
      <h1 className="font-serif text-2xl font-medium">That page does not exist</h1>
      <p className="mt-2">The project or record may have been deleted.</p>
      <p className="mt-4"><Link className="link" href="/dashboard">Go to the dashboard</Link></p>
    </main>
  );
}
