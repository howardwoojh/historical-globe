import { createFileRoute } from "@tanstack/react-router";
import { CenturyPage } from "@/components/editorial/CenturyPage";

export const Route = createFileRoute("/")({
  ssr: false,
  component: Home,
});

function Home() {
  return <CenturyPage />;
}
