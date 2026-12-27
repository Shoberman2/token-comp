import { OrgJoinClaim } from "@/components/OrgJoinClaim";

export const metadata = {
  title: "Join an organization",
};

export default async function OrgJoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <div className="below-account">
      <OrgJoinClaim code={code} />
    </div>
  );
}
