import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { CareerFinanceHeader } from "@/components/finance/CareerFinanceHeader";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { ArrowLeft, Factory, Package, ClipboardList, Users, FileText } from "lucide-react";
import { useMerchFactory } from "@/hooks/useMerchFactory";
import { ProductCatalogManager } from "@/components/merch-factory/ProductCatalogManager";
import { ProductionQueue } from "@/components/merch-factory/ProductionQueue";
import { FactoryWorkerRoster } from "@/components/merch-factory/FactoryWorkerRoster";
import { FactoryContractsManager } from "@/components/merch-factory/FactoryContractsManager";
import { FactoryCard } from "@/components/merch-factory/FactoryCard";
import { VipGate } from "@/components/company/VipGate";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";

export default function MerchFactoryManagement() {
  const { companyId } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useSectionTab("catalog", ["catalog","production","workers","contracts"]);
  
  const { data: factory, isLoading } = useMerchFactory(companyId);
  
  if (isLoading) {
    return (
      <div className="container mx-auto p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-muted rounded w-1/3" />
          <div className="h-64 bg-muted rounded" />
        </div>
      </div>
    );
  }
  
  if (!factory) {
    return (
      <div className="container mx-auto p-6">
        <div className="text-center py-12">
          <Factory className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
          <h2 className="text-xl font-semibold">Factory Not Found</h2>
          <p className="text-muted-foreground mb-4">The factory you're looking for doesn't exist.</p>
          <Button onClick={() => navigate(-1)}>Go Back</Button>
        </div>
      </div>
    );
  }
  
  return (
    <VipGate feature="Merchandise Factory" description="Produce merch and fulfill orders.">
      <FMPageScaffold
        className={uiV2Class}
        title={factory.name}
        subtitle={`${factory.city?.name}, ${factory.city?.country}`}
        icon={Factory}
        backTo="/my-companies"
        backLabel="Back to Companies"
      >
        
        {uiV2Class && <CareerFinanceHeader eyebrow="Business / Manufacturing" scene="merch" title={factory.name} description="Manage catalogue pricing, production queues, workers and supplier orders." />}
        <div className="grid gap-4 xl:grid-cols-3">
          <div className="xl:col-span-1">
            <FactoryCard factory={factory} />
          </div>
          
          <div className="xl:col-span-2">
            <Tabs value={tab} onValueChange={setTab} className="space-y-3">
              <SummaryTabsList label="Management sections" className="grid-cols-2 lg:grid-cols-4">
            <SummaryTab tab="catalog" title="Catalog" icon={Package} description="Products and pricing" />
            <SummaryTab tab="production" title="Production" icon={ClipboardList} description="Manufacturing queue" />
            <SummaryTab tab="workers" title="Workers" icon={Users} description="Staff and capacity" />
            <SummaryTab tab="contracts" title="Contracts" icon={FileText} description="Supplier orders" />
          </SummaryTabsList>
              
              <TabsContent value="catalog">
                <ProductCatalogManager factoryId={factory.id} />
              </TabsContent>
              
              <TabsContent value="production">
                <ProductionQueue factoryId={factory.id} />
              </TabsContent>
              
              <TabsContent value="workers">
                <FactoryWorkerRoster factoryId={factory.id} />
              </TabsContent>
              
              <TabsContent value="contracts">
                <FactoryContractsManager factoryId={factory.id} />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </FMPageScaffold>
    </VipGate>
  );
}
