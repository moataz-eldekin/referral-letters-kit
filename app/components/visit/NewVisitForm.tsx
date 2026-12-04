"use client";

import { FlaskConical, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/ErrorNotice";
import { Field, Input, Select, Textarea } from "@/components/ui/Field";
import { asAppError, postJson } from "@/lib/client";
import { formatDay } from "@/lib/format";
import { LETTER_LABELS } from "@/lib/sections";
import type { SampleVisit } from "@/lib/samples";
import type { SpecialtyOption } from "@/lib/specialties";
import type { AppError } from "@/lib/types";

const MAX_NOTE_CHARS = 30_000;

export function NewVisitForm({ samples, specialties }: { samples: SampleVisit[]; specialties: SpecialtyOption[] }) {
  const label = (key: string) => specialties.find((x) => x.key === key)?.label ?? key;
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [patientName, setPatientName] = useState("");
  const [dob, setDob] = useState("");
  const [sex, setSex] = useState("");
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [setting, setSetting] = useState("Clinic visit");
  const [letterType, setLetterType] = useState("referral");
  const [specialty, setSpecialty] = useState(specialties[0]?.key ?? "cardiology");
  const [recipientName, setRecipientName] = useState("");
  const [practice, setPractice] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  async function create(body: unknown, key: string) {
    setBusy(key);
    setError(null);
    try {
      const { id } = await postJson<{ id: string }>("/api/visits", body);
      router.push(`/visits/${id}`);
    } catch (err) {
      setError(asAppError(err));
      setBusy(null);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void create({ patientName, dob, sex, visitDate, setting, letterType, specialty, recipient: { name: recipientName, practice }, note }, "form");
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name)) return setError({ title: "Text files only", message: "Upload a .txt or .md file, or paste the note." });
    if (file.size > MAX_NOTE_CHARS * 2) return setError({ title: "File too large", message: "Notes can be up to 30,000 characters." });
    setNote((await file.text()).slice(0, MAX_NOTE_CHARS));
  }

  return (
    <div className="flex flex-col gap-10">
      {samples.length ? (
        <section className="flex flex-col gap-4" aria-labelledby="samples-heading">
          <div className="flex items-center gap-2">
            <FlaskConical aria-hidden className="h-5 w-5" strokeWidth={1.5} />
            <h2 id="samples-heading" className="text-[24px] font-medium tracking-[-0.02em]">
              Start with a sample visit
            </h2>
          </div>
          <p className="text-[14px] text-graphite">Synthetic visit notes written for this kit. Each one hides something a letter could get wrong.</p>
          <ul className="grid gap-3 md:grid-cols-2">
            {samples.map((s) => (
              <li key={s.slug} className="flex flex-col gap-3 rounded-[16px] border border-fog bg-paper p-5">
                <div className="flex flex-col gap-1">
                  <span className="text-[16px] font-medium">{s.title}</span>
                  <span className="text-[14px] text-graphite">
                    {s.patient.name} · {s.setting} · {formatDay(s.visitDate)}
                  </span>
                </div>
                <p className="text-[14px]">{s.blurb}</p>
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  <Badge tone="outline">{LETTER_LABELS[s.letterType]}</Badge>
                  <Badge tone="outline">{label(s.specialty)}</Badge>
                  <Button size="sm" className="ml-auto" disabled={busy !== null} onClick={() => create({ sample: s.slug }, s.slug)}>
                    {busy === s.slug ? "Loading..." : "Load visit"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {error ? <ErrorNotice error={error} /> : null}

      <form onSubmit={submit} className="flex flex-col gap-6" aria-labelledby="own-heading">
        <h2 id="own-heading" className="text-[24px] font-medium tracking-[-0.02em]">
          Or paste your own note
        </h2>
        <div className="flex flex-col gap-5 rounded-[16px] bg-paper p-6 md:p-8">
          <div className="grid gap-5 md:grid-cols-[1.5fr_1fr_1fr]">
            <Field label="Patient name" htmlFor="patient-name">
              <Input id="patient-name" value={patientName} onChange={(e) => setPatientName(e.target.value)} maxLength={120} required />
            </Field>
            <Field label="Date of birth (optional)" htmlFor="dob">
              <Input id="dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
            </Field>
            <Field label="Sex (optional)" htmlFor="sex">
              <Select id="sex" value={sex} onChange={(e) => setSex(e.target.value)}>
                <option value="">Not given</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Visit date" htmlFor="visit-date">
              <Input id="visit-date" type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} required />
            </Field>
            <Field label="Where" htmlFor="setting">
              <Select id="setting" value={setting} onChange={(e) => setSetting(e.target.value)}>
                <option>Clinic visit</option>
                <option>Telehealth visit</option>
                <option>Urgent care visit</option>
                <option>Consultation</option>
                <option>Hospital discharge</option>
              </Select>
            </Field>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Letter" htmlFor="letter-type">
              <Select id="letter-type" value={letterType} onChange={(e) => setLetterType(e.target.value)}>
                <option value="referral">Referral to a specialist</option>
                <option value="consult">Consult letter back to the referring doctor</option>
              </Select>
            </Field>
            <Field label={letterType === "referral" ? "Specialty you are referring to" : "Your specialty"} htmlFor="specialty" hint={letterType === "referral" ? "Picks the checklist the letter is checked against." : undefined}>
              <Select id="specialty" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
                {specialties.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="To" htmlFor="recipient" hint={letterType === "referral" ? "The specialist, e.g. Dr. Priya Shah." : "The doctor who referred the patient."}>
              <Input id="recipient" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} maxLength={120} required />
            </Field>
            <Field label="Practice (optional)" htmlFor="practice">
              <Input id="practice" value={practice} onChange={(e) => setPractice(e.target.value)} maxLength={160} />
            </Field>
          </div>
          <Field label="Visit note" htmlFor="note" hint="Use de-identified or synthetic notes until you have a BAA in place. Up to 30,000 characters.">
            <Textarea id="note" rows={14} value={note} onChange={(e) => setNote(e.target.value)} maxLength={MAX_NOTE_CHARS} placeholder="Paste the whole note: history, results, assessment and plan." required />
          </Field>
          <div>
            <input ref={fileRef} type="file" accept=".txt,.md,text/plain,text/markdown" className="hidden" onChange={onFile} />
            <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
              <Upload aria-hidden className="h-4 w-4" strokeWidth={1.5} />
              Load a .txt or .md file
            </Button>
          </div>
        </div>
        <Button type="submit" disabled={busy !== null}>
          {busy === "form" ? "Saving..." : "Save and continue"}
        </Button>
      </form>
    </div>
  );
}
