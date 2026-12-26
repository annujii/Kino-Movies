import RouletteClient from "@/components/RouletteClient";
import { fetchCatalog } from "@/lib/api";

export const metadata = {
  title: "Movie Roulette — Random Movie Picker by Mood (Kya Dekhein Aaj Raat?)",
  description:
    "Can't decide what to watch? Spin KINOMOVIES's free random movie picker by mood, language, genre, and rating — zero login required.",
  keywords: [
    "random movie picker by mood",
    "movie roulette picker",
    "kya dekhein aaj raat movie picker",
    "what to watch tonight mood generator",
    "random bollywood movie picker",
  ],
  alternates: { canonical: "/roulette" },
};

export default async function RoulettePage() {
  const data = await fetchCatalog({ category: "trending", page: 1 });
  return (
    <div className="page-shell pt-28 pb-16">
      <RouletteClient seedItems={data.items || []} />
    </div>
  );
}
