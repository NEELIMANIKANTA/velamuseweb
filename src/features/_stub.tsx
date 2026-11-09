import { PageHeader, Empty } from '@/components/ui';

/** Temporary screen until the feature is built. */
export function stub(title: string) {
  const C = () => (
    <>
      <PageHeader title={title} />
      <Empty title="Coming soon" message="This screen is being built." />
    </>
  );
  C.displayName = title;
  return C;
}
