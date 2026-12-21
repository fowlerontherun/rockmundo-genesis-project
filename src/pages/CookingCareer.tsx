import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { ChefHat } from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { CookingPractice } from "@/features/cooking/CookingPractice";
import { CookingTechniquePractice } from "@/features/cooking/CookingTechniquePractice";
import { CookingLiveTechniques } from "@/features/cooking/CookingLiveTechniques";
import { CookingRecipeBook } from "@/features/cooking/CookingRecipeBook";
import { CookingInventory } from "@/features/cooking/CookingInventory";
import { CookingLiveKitchen } from "@/features/cooking/CookingLiveKitchen";
import { CookingCityMarket } from "@/features/cooking/CookingCityMarket";
import { CookingPlayerStalls } from "@/features/cooking/CookingPlayerStalls";
import { CookingStallHistory } from "@/features/cooking/CookingStallHistory";
import { CookingRecipeShoppingList } from "@/features/cooking/CookingRecipeShoppingList";

export default function CookingCareer() {
  return <FMPageScaffold className={uiV2Class} title="Cooking" eyebrow="Cooking career" icon={ChefHat}
    subtitle="Practise pan timing or prepare real food when local ingredients and recipes are available."
    backTo="/career" backLabel="Back to Career">
    {uiV2Class && <CareerFinanceHeader eyebrow="Crafting / Cooking" scene="restaurant" title="Your kitchen" description="Prepare recipes, manage ingredients and sell food using existing live kitchen and market systems." />}
    <section aria-label="Kitchen" className="space-y-4"><h2 className="text-lg font-semibold">Prepare food</h2><CookingLiveKitchen /><CookingRecipeShoppingList /><CookingRecipeBook /><CookingInventory /></section>
    <details className={uiV2Class ? "rm-game-panel rounded-md border bg-card p-3" : "rounded-xl border bg-card p-4"}><summary className="cursor-pointer font-semibold">Markets and player stalls</summary><div className="mt-4 space-y-4"><CookingCityMarket /><CookingPlayerStalls /><CookingStallHistory /></div></details>
    <details className={uiV2Class ? "rm-game-panel rounded-md border bg-card p-3" : "rounded-xl border bg-card p-4"}><summary className="cursor-pointer font-semibold">Practice and techniques</summary><div className="mt-4 space-y-4"><CookingLiveTechniques /><CookingPractice /><CookingTechniquePractice /></div></details>
  </FMPageScaffold>;
}
