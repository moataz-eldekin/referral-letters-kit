import { connection } from "next/server";
import { NewVisitForm } from "@/components/visit/NewVisitForm";
import { PageHeading } from "@/components/ui/Card";
import { requirePageUser } from "@/lib/auth";
import { listSamples } from "@/lib/samples";
import { listSpecialties } from "@/lib/specialties";

export default async function NewVisitPage() {
  await connection();
  await requirePageUser("provider");
  const samples = await listSamples();
  return (
    <div className="flex flex-col">
      <section className="mx-auto w-full max-w-[1200px] px-6 pt-10 pb-12">
        <PageHeading before="New referral" highlight="letter">
          Paste the visit note, then choose the letter type, the specialty and who it is to. You review and approve the letter before it goes anywhere.
        </PageHeading>
      </section>
      <section className="bg-cream">
        <div className="mx-auto w-full max-w-[880px] px-6 py-12">
          <NewVisitForm samples={samples} specialties={listSpecialties()} />
        </div>
      </section>
    </div>
  );
}
