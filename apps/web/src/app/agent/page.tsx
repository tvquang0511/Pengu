import AgentConsolePage from "@/features/agent/pages/AgentConsolePage";

type AgentQuery = {
  storyId?: string | string[];
  runId?: string | string[];
};

function firstVal(v?: string | string[]) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<AgentQuery>;
}) {
  const query = await searchParams;
  return (
    <AgentConsolePage
      initialStoryId={firstVal(query.storyId)}
      initialRunId={firstVal(query.runId)}
    />
  );
}
