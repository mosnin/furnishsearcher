"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "convex/react";
import { useUser } from "@clerk/nextjs";
import { BadgeCheck, CircleDashed, ExternalLink, Loader2, Mail, Phone, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AvatarUpload } from "@/components/avatar-upload";
import { PhotoUpload, useConvexUploader, type PhotoItem, type Uploader } from "@/components/photo-upload";
import { PhoneVerifyDialog } from "@/components/phone-verify-dialog";
import { Field, controlClass } from "@/components/listing-form/field";
import { useLeaveGuard } from "@/components/listing-form/use-leave-guard";
import { normalizeState } from "@/lib/taxonomy";
import { errorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { DashboardPageSkeleton } from "./states";
import { PageContainer, PageHeader, SectionCard } from "./ui";

export interface ProfileUser {
  _id: string;
  name: string;
  role: "tenant" | "landlord" | "admin";
  firstName?: string;
  lastName?: string;
  displayName?: string;
  phone?: string;
  phoneVerified?: boolean;
  identityVerified?: boolean;
  profilePhoto?: string;
  avatar?: string;
  city?: string;
  state?: string;
  hometown?: string;
  occupation?: string;
  company?: string;
  bio?: string;
  petInfo?: string;
  petPhoto?: string;
  languages?: string[];
}

const optionalText = (max: number) => z.string().trim().max(max, `Keep it under ${max} characters`);

const profileSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name").max(60),
  lastName: optionalText(60),
  displayName: optionalText(60),
  phone: z
    .string()
    .trim()
    .refine((s) => s === "" || /^\+?[0-9 ()\-.]{7,30}$/.test(s), "Enter a valid phone number"),
  city: optionalText(80),
  state: z.string().trim().refine((s) => s === "" || !!normalizeState(s), "Use a US state name or two-letter code"),
  hometown: optionalText(80),
  occupation: optionalText(80),
  company: optionalText(80),
  bio: optionalText(1000),
  languages: z
    .string()
    .trim()
    .refine((s) => s.split(",").filter((x) => x.trim()).length <= 10, "Up to 10 languages"),
  petInfo: optionalText(500),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;

export type ProfilePatch = Omit<ProfileFormValues, "languages"> & { languages: string[] };

function defaults(u: ProfileUser): ProfileFormValues {
  return {
    firstName: u.firstName ?? u.name.split(" ")[0] ?? "",
    lastName: u.lastName ?? "",
    displayName: u.displayName ?? "",
    phone: u.phone ?? "",
    city: u.city ?? "",
    state: u.state ?? "",
    hometown: u.hometown ?? "",
    occupation: u.occupation ?? "",
    company: u.company ?? "",
    bio: u.bio ?? "",
    languages: (u.languages ?? []).join(", "),
    petInfo: u.petInfo ?? "",
  };
}

function VerificationRow({ icon: Icon, label, verified, action }: { icon: typeof Mail; label: string; verified: boolean; action?: React.ReactNode }) {
  return (
    <li className="flex min-h-[52px] items-center gap-3 py-2">
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex-1 text-sm text-foreground">{label}</span>
      {verified ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
          <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Verified
        </span>
      ) : (
        action ?? (
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
            <CircleDashed className="h-3.5 w-3.5" aria-hidden /> Not verified
          </span>
        )
      )}
    </li>
  );
}

/** Presentational profile editor: public fields, avatar, pet photo and read-only verification. */
export function ProfileView({
  user,
  emailVerified,
  uploader,
  onSave,
  onPhoto,
}: {
  user: ProfileUser;
  emailVerified: boolean;
  uploader: Uploader;
  onSave: (patch: ProfilePatch) => Promise<void>;
  onPhoto: (field: "profilePhoto" | "petPhoto", item: PhotoItem | null) => Promise<void>;
}) {
  const initial = useMemo(() => defaults(user), [user]);
  const form = useForm<ProfileFormValues>({ resolver: zodResolver(profileSchema), defaultValues: initial, mode: "onTouched" });
  const { register, formState } = form;
  const e = formState.errors;
  useLeaveGuard(formState.isDirty && !formState.isSubmitting);
  const isHost = user.role === "landlord" || user.role === "admin";
  const photo = user.profilePhoto ?? user.avatar;
  const displayName = user.displayName || user.firstName || user.name;

  const submit = form.handleSubmit(async (v) => {
    try {
      await onSave({ ...v, languages: v.languages.split(",").map((s) => s.trim()).filter(Boolean) });
      form.reset(v);
      toast.success("Profile saved");
    } catch (err) {
      toast.error(errorMessage(err));
    }
  });

  const text = (name: keyof ProfileFormValues, label: string, opts: { hint?: string; optional?: boolean; autoComplete?: string; className?: string } = {}) => (
    <Field id={`pf-${name}`} label={label} hint={opts.hint} optional={opts.optional} error={e[name]?.message} className={opts.className}>
      {(aria) => <Input {...aria} {...register(name)} autoComplete={opts.autoComplete} className={controlClass} />}
    </Field>
  );

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader
        title="Profile"
        description="What hosts and guests see about you. Your email and phone are never shown publicly."
        actions={
          isHost ? (
            <Button asChild variant="outline" className="press h-11 gap-1.5">
              <Link href={`/landlords/${user._id}`} target="_blank">
                Preview host profile <ExternalLink className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <form onSubmit={submit} noValidate className="space-y-6">
          <SectionCard title="About you">
            <div className="mb-6 flex items-center gap-4">
              <AvatarUpload name={displayName} url={photo} uploader={uploader} onUploaded={(item) => onPhoto("profilePhoto", item)} />
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-foreground">{displayName}</p>
                <p className="text-sm text-muted-foreground">A clear photo of your face builds trust.</p>
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {text("firstName", "First name", { autoComplete: "given-name" })}
              {text("lastName", "Last name", { optional: true, autoComplete: "family-name", hint: "Only your first name is shown publicly." })}
              {text("displayName", "Display name", { optional: true, hint: "Shown instead of your first name." })}
              {text("occupation", "Occupation", { optional: true, hint: "Example: Travel nurse (ICU)" })}
              {text("company", "Company", { optional: true })}
              {text("languages", "Languages", { optional: true, hint: "Separate with commas" })}
              <Field id="pf-bio" label="Bio" optional error={e.bio?.message} hint="A few sentences about you and why you travel or host." className="sm:col-span-2">
                {(aria) => <Textarea {...aria} {...register("bio")} rows={4} maxLength={1000} />}
              </Field>
            </div>
          </SectionCard>

          <SectionCard title="Location and contact">
            <div className="grid gap-5 sm:grid-cols-2">
              {text("city", "City", { optional: true, autoComplete: "address-level2" })}
              {text("state", "State", { optional: true, autoComplete: "address-level1" })}
              {text("hometown", "Hometown", { optional: true })}
              <Field id="pf-phone" label="Phone" optional error={e.phone?.message} hint="Private. Changing it resets verification.">
                {(aria) => <Input {...aria} {...register("phone")} type="tel" autoComplete="tel" className={controlClass} />}
              </Field>
            </div>
          </SectionCard>

          {user.role !== "landlord" && (
            <SectionCard title="Pets" description="Optional. Helps hosts who allow pets say yes faster.">
              <div className="space-y-5">
                <Field id="pf-petInfo" label="About your pet" optional error={e.petInfo?.message} hint="Example: 6-year-old beagle, house-trained, 25 lb">
                  {(aria) => <Textarea {...aria} {...register("petInfo")} rows={2} maxLength={500} />}
                </Field>
                <PhotoUpload
                  value={user.petPhoto ? [{ value: user.petPhoto, url: user.petPhoto }] : []}
                  onChange={(items) => void onPhoto("petPhoto", items[items.length - 1] ?? null)}
                  uploader={uploader}
                  max={1}
                />
              </div>
            </SectionCard>
          )}

          <div className="sticky bottom-[calc(56px+env(safe-area-inset-bottom))] z-10 -mx-4 flex justify-end border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border md:bottom-0">
            <Button type="submit" className="press h-11 gap-2" disabled={formState.isSubmitting || !formState.isDirty}>
              {formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {formState.isDirty ? "Save profile" : "Saved"}
            </Button>
          </div>
        </form>

        <div className="space-y-6">
          <SectionCard title="Verification" description="Badges come from completed checks, never self-reported.">
            <ul className="divide-y divide-border">
              <VerificationRow icon={Mail} label="Email" verified={emailVerified} />
              <VerificationRow
                icon={Phone}
                label="Phone"
                verified={Boolean(user.phoneVerified)}
                action={<PhoneVerifyDialog phone={user.phone} trigger={<Button variant="outline" size="sm" className="press h-10">Coming soon</Button>} />}
              />
              <VerificationRow icon={ShieldCheck} label="Identity" verified={Boolean(user.identityVerified)} />
            </ul>
            {!user.identityVerified && (
              <p className={cn("mt-3 text-xs text-muted-foreground")}>ID verification is not open yet. We&apos;ll email you when it is.</p>
            )}
          </SectionCard>
        </div>
      </div>
    </PageContainer>
  );
}

export function MyProfile() {
  const { user } = useCurrentUser();
  const { user: clerkUser } = useUser();
  const update = useMutation(api.users.updateProfile);
  const uploader = useConvexUploader();
  if (!user) return <DashboardPageSkeleton stats={0} />;
  const emailVerified = clerkUser?.primaryEmailAddress?.verification?.status === "verified";
  return (
    <ProfileView
      key={user._id}
      user={user}
      emailVerified={emailVerified}
      uploader={uploader}
      onSave={async (patch) => {
        await update(patch);
      }}
      onPhoto={async (field, item) => {
        try {
          await update({ [field]: item ? item.value : "" });
          if (field === "petPhoto") toast.success(item ? "Pet photo saved" : "Pet photo removed");
        } catch (err) {
          // AvatarUpload reports its own errors.
          if (field === "petPhoto") toast.error(errorMessage(err));
          throw err;
        }
      }}
    />
  );
}
