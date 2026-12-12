import SettingsPage from "@/features/settings/pages/SettingsPage";

type SettingsQuery = {
  tab?: string | string[];
  connected?: string | string[];
  count?: string | string[];
  socialError?: string | string[];
};

function firstValue(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SettingsQuery>;
}) {
  const query = await searchParams;
  return (
    <SettingsPage
      searchParams={{
        tab: firstValue(query.tab),
        connected: firstValue(query.connected),
        count: firstValue(query.count),
        socialError: firstValue(query.socialError),
      }}
    />
  );
}
