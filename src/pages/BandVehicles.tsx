import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { useState } from "react";
import { planStageCargo } from "@/utils/stageCargoPlanning";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Truck,
  Bus,
  Car,
  Package,
  DollarSign,
  Gauge,
  Users,
  Wrench,
  ShoppingCart,
  Calendar,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import vanImg from "@/assets/vehicles/van.jpg";
import sprinterImg from "@/assets/vehicles/sprinter.jpg";
import truckImg from "@/assets/vehicles/truck.jpg";
import tourBusImg from "@/assets/vehicles/tour_bus.jpg";
import sleeperBusImg from "@/assets/vehicles/sleeper_bus.jpg";

const VEHICLE_IMAGES: Record<string, string> = {
  van: vanImg,
  sprinter: sprinterImg,
  truck: truckImg,
  tour_bus: tourBusImg,
  sleeper_bus: sleeperBusImg,
};

const getVehicleImage = (type: string) => VEHICLE_IMAGES[type] || vanImg;

interface VehicleCatalogItem {
  id: string;
  name: string;
  vehicle_type: string;
  capacity_units: number;
  purchase_cost: number;
  rental_daily_cost: number;
  lease_monthly_cost: number;
  comfort_rating: number;
  speed_modifier: number;
  fuel_cost_per_km: number;
  description: string;
}

interface BandVehicle {
  id: string;
  band_id: string;
  name: string;
  vehicle_type: string;
  capacity_units: number;
  condition_percent: number;
  is_owned: boolean;
  is_leased: boolean;
  lease_payments_made: number;
  lease_payments_total: number;
  comfort_rating: number;
  total_km_traveled: number;
  breakdown_risk: number;
  rental_end_date?: string | null;
}

const VEHICLE_ICONS: Record<string, typeof Car> = {
  van: Car,
  sprinter: Car,
  tour_bus: Bus,
  sleeper_bus: Bus,
  truck: Truck,
};

export default function BandVehicles() {
  const [sectionTab, setSectionTab] = useSectionTab("owned", ["owned", "catalog"]);
  const { profileId } = useActiveProfile();
  const queryClient = useQueryClient();
  const [selectedVehicle, setSelectedVehicle] = useState<VehicleCatalogItem | null>(null);
  const [purchaseType, setPurchaseType] = useState<"buy" | "rent" | "lease">("buy");
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);

  // Fetch user's band
  const { data: band, isPending: bandLoading, isError: bandError, refetch: retryBand } = useQuery({
    queryKey: ["user-band", profileId],
    queryFn: async () => {
      if (!profileId) return null;
      const { data: membership, error: membershipError } = await supabase
        .from("band_members")
        .select("band_id")
        .eq("profile_id", profileId)
        .eq("member_status", "active")
        .order("joined_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (membershipError) throw membershipError;
      
      if (!membership?.band_id) return null;
      
      const { data: bandData, error: bandError } = await supabase
        .from("bands")
        .select("id, name, band_balance, leader_id")
        .eq("id", membership.band_id)
        .single();
      
      if (bandError) throw bandError;
      return bandData || null;
    },
    enabled: !!profileId,
  });

  // Fetch vehicle catalog
  const { data: catalog = [] } = useQuery({
    queryKey: ["vehicle-catalog"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vehicle_catalog")
        .select("*")
        .order("purchase_cost", { ascending: true });
      if (error) throw error;
      return data as VehicleCatalogItem[];
    },
  });

  // Fetch band's vehicles
  const { data: bandVehicles = [], isLoading: vehiclesLoading, isError: vehiclesError, refetch: retryVehicles } = useQuery({
    queryKey: ["band-vehicles", band?.id],
    queryFn: async () => {
      if (!band?.id) return [];
      const { data, error } = await supabase
        .from("band_vehicles")
        .select("*")
        .eq("band_id", band.id);
      if (error) throw error;
      return data as BandVehicle[];
    },
    enabled: !!band?.id,
  });

  // Fetch the physical items needed for the current stage rig, not just a total.
  const { data: equipment = [], isLoading: equipmentLoading, isError: equipmentError, refetch: retryEquipment } = useQuery({
    queryKey: ["band-stage-cargo", band?.id],
    queryFn: async () => {
      if (!band?.id) return [];
      const { data, error } = await supabase
        .from("band_stage_equipment")
        .select("id,equipment_name,equipment_type,size_units,vehicle_id,is_active,quality_rating,condition_rating")
        .eq("band_id", band.id);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!band?.id,
  });

  const purchaseVehicleMutation = useMutation({
    mutationFn: async ({
      vehicleId,
      type,
    }: {
      vehicleId: string;
      type: "buy" | "rent" | "lease";
    }) => {
      if (!band?.id) throw new Error("No band found");

      const { data: cost, error } = await (supabase as any).rpc("acquire_band_vehicle_atomic", {
        p_band_id: band.id,p_vehicle_catalog_id: vehicleId,p_type: type,
      });
      if (error) throw error;
      return { cost: Number(cost), type };
    },
    onSuccess: ({ cost, type }) => {
      toast({
        title: "Vehicle Acquired!",
        description: `You ${type === "buy" ? "purchased" : type === "lease" ? "leased" : "rented"} the vehicle for $${cost.toLocaleString()}`,
      });
      queryClient.invalidateQueries({ queryKey: ["band-vehicles"] });
      queryClient.invalidateQueries({ queryKey: ["user-band"] });
      setConfirmDialogOpen(false);
      setSelectedVehicle(null);
    },
    onError: (error) => {
      toast({
        title: "Transaction Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const cargo = planStageCargo(equipment, bandVehicles, Date.now());
  const cargoReady = !vehiclesLoading && !equipmentLoading && !vehiclesError && !equipmentError;
  const hasCapacityIssue = cargoReady && !cargo.fits;

  const getVehicleIcon = (type: string) => {
    const Icon = VEHICLE_ICONS[type] || Car;
    return <Icon className="h-5 w-5" />;
  };

  const getConditionColor = (percent: number) => {
    if (percent >= 75) return "text-green-500";
    if (percent >= 50) return "text-yellow-500";
    if (percent >= 25) return "text-orange-500";
    return "text-red-500";
  };

  if (bandLoading && profileId) return <FMPageScaffold title="Band Vehicles" icon={Truck} backTo="/hub/band"><p role="status">Loading your band...</p></FMPageScaffold>;
  if (bandError) return <FMPageScaffold title="Band Vehicles" icon={Truck} backTo="/hub/band"><Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertTitle>Unable to check band membership</AlertTitle><AlertDescription>Band details could not be loaded. <Button variant="outline" size="sm" onClick={() => void retryBand()}>Retry</Button></AlertDescription></Alert></FMPageScaffold>;

  if (!band) {
    return (
      <FMPageScaffold title="Band Vehicles" icon={Truck} backTo="/hub/band">
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>No Band Found</AlertTitle>
          <AlertDescription>
            You need to be in a band to manage vehicles. Create or join a band first.
          </AlertDescription>
        </Alert>
      </FMPageScaffold>
    );
  }

  return (
    <FMPageScaffold
      title="Band Vehicles"
      subtitle="Manage your band's transportation for tours and gigs"
      icon={Truck}
      backTo="/hub/band"
    >

      {/* Cargo planning uses the same live rig selection as Stage Equipment. */}
      <Card className={hasCapacityIssue ? "border-destructive" : ""}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" /> Stage Equipment Cargo
          </CardTitle>
          <CardDescription>Plan the current band stage rig across individual vehicles. This is a packing estimate, not a transport booking or arrival confirmation.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {vehiclesLoading || equipmentLoading ? <p role="status">Checking equipment and vehicles…</p> : vehiclesError || equipmentError ? (
            <Alert variant="destructive">
              <AlertTitle>Unable to calculate cargo</AlertTitle>
              <AlertDescription>Equipment or vehicle records could not be loaded. <Button variant="outline" size="sm" onClick={() => { void retryVehicles(); void retryEquipment(); }}>Retry</Button></AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <span>Current rig: {cargo.selectedCount} items · {cargo.totalUnits} known units</span>
                <span>Usable vehicle capacity: {cargo.totalCapacity} units</span>
              </div>
              <p className="text-xs text-muted-foreground">Selection: {cargo.selectionMode === "selected" ? "manual stage setup" : cargo.selectionMode === "automatic" ? "automatic best-per-type setup" : "house equipment only"}. Personal instruments, crew, merchandise, and other inventory are not included.</p>
              {cargo.loads.map(vehicle => (
                <div key={vehicle.id} className="space-y-1 rounded-md border p-3">
                  <div className="flex justify-between gap-2 text-sm"><strong>{vehicle.name}</strong><span>{vehicle.used}/{vehicle.capacity} units</span></div>
                  <Progress value={vehicle.capacity > 0 ? Math.min(100, vehicle.used / vehicle.capacity * 100) : 0} />
                  <p className="text-xs text-muted-foreground">{vehicle.items.length ? vehicle.items.map(item => item.equipment_name).join(", ") : "No stage equipment allocated in this estimate."}</p>
                </div>
              ))}
              {cargo.unavailableVehicles.length > 0 && <p className="text-sm text-muted-foreground">Excluded vehicles (expired rental, broken or unknown capacity): {cargo.unavailableVehicles.map(v => v.name).join(", ")}.</p>}
              {cargo.unknownSize.length > 0 && <Alert><AlertTitle>Equipment size missing</AlertTitle><AlertDescription>{cargo.unknownSize.map(item => item.equipment_name).join(", ")}. Their capacity requirements are unknown.</AlertDescription></Alert>}
              {cargo.unpacked.length > 0 && <Alert variant="destructive"><AlertTitle>Items did not fit in suggested packing</AlertTitle><AlertDescription>{cargo.unpacked.map(item => item.equipment_name).join(", ")}. Try a different loadout, rearrange the cargo or obtain suitable transport.</AlertDescription></Alert>}
              {cargo.reassigned.length > 0 && <p className="text-sm text-muted-foreground">Suggested changes to recorded vehicle assignments: {cargo.reassigned.map(item => item.equipment_name).join(", ")}. No changes have been saved.</p>}
              {cargo.fits && cargo.selectedCount > 0 && <p className="text-sm flex gap-2 items-center"><CheckCircle2 className="h-4 w-4" /> The selected rig fits in this suggested packing plan.</p>}
              {bandVehicles.length === 0 && <p className="text-sm text-muted-foreground">No band vehicles. Browse the catalogue below or use venue equipment.</p>}
            </>
          )}
        </CardContent>
      </Card>

      <Tabs value={sectionTab} onValueChange={setSectionTab}>
        <SummaryTabsList label="Band vehicle sections" className="grid-cols-2">
          <SummaryTab tab="owned" title="Your vehicles" icon={CheckCircle2} value={bandVehicles.length} description="Owned by the band" />
          <SummaryTab tab="catalog" title="Vehicle catalog" icon={ShoppingCart} description="Available to buy" />
        </SummaryTabsList>

        <TabsContent value="owned" className="space-y-4">
          {bandVehicles.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Truck className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">No vehicles yet. Check out the catalog!</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {bandVehicles.map((vehicle) => (
                <Card key={vehicle.id} className="overflow-hidden">
                  <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
                    <img
                      src={getVehicleImage(vehicle.vehicle_type)}
                      alt={`${vehicle.name} band tour vehicle`}
                      loading="lazy"
                      width={896}
                      height={512}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      {getVehicleIcon(vehicle.vehicle_type)}
                      {vehicle.name}
                    </CardTitle>
                    <CardDescription className="flex gap-2">
                      {vehicle.is_owned && <Badge variant="default">Owned</Badge>}
                      {vehicle.is_leased && (
                        <Badge variant="secondary">
                          Leased ({vehicle.lease_payments_made}/{vehicle.lease_payments_total})
                        </Badge>
                      )}
                      {!vehicle.is_owned && !vehicle.is_leased && (
                        <Badge variant="outline">Rented</Badge>
                      )}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div className="flex items-center gap-2">
                        <Package className="h-4 w-4 text-muted-foreground" />
                        <span>{vehicle.capacity_units} units</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        <span>{vehicle.comfort_rating}% comfort</span>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span>Condition</span>
                        <span className={getConditionColor(vehicle.condition_percent)}>
                          {vehicle.condition_percent}%
                        </span>
                      </div>
                      <Progress value={vehicle.condition_percent} />
                    </div>

                    {vehicle.breakdown_risk > 0.1 && (
                      <Alert variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertDescription>
                          High breakdown risk ({Math.round(vehicle.breakdown_risk * 100)}%). Schedule
                          maintenance!
                        </AlertDescription>
                      </Alert>
                    )}

                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1">
                        <Wrench className="h-4 w-4 mr-1" />
                        Maintain
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="catalog" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-muted-foreground">
              Band Balance: <span className="font-bold">${(band.band_balance || 0).toLocaleString()}</span>
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {catalog.map((vehicle) => (
              <Card key={vehicle.id} className="flex flex-col overflow-hidden">
                <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
                  <img
                    src={getVehicleImage(vehicle.vehicle_type)}
                    alt={`${vehicle.name} band vehicle`}
                    loading="lazy"
                    width={896}
                    height={512}
                    className="h-full w-full object-cover"
                  />
                </div>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    {getVehicleIcon(vehicle.vehicle_type)}
                    {vehicle.name}
                  </CardTitle>
                  <CardDescription>{vehicle.description}</CardDescription>
                </CardHeader>
                <CardContent className="flex-1 space-y-4">
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="flex items-center gap-1">
                      <Package className="h-3 w-3 text-muted-foreground" />
                      <span>{vehicle.capacity_units} units</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Users className="h-3 w-3 text-muted-foreground" />
                      <span>{vehicle.comfort_rating}% comfort</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Gauge className="h-3 w-3 text-muted-foreground" />
                      <span>{vehicle.speed_modifier}x speed</span>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t">
                    <div className="flex justify-between text-sm">
                      <span>Buy</span>
                      <span className="font-bold">${vehicle.purchase_cost.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>Lease</span>
                      <span>${vehicle.lease_monthly_cost.toLocaleString()}/mo</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span>Rent</span>
                      <span>${vehicle.rental_daily_cost.toLocaleString()}/day</span>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setSelectedVehicle(vehicle);
                        setPurchaseType("buy");
                        setConfirmDialogOpen(true);
                      }}
                      disabled={(band.band_balance || 0) < vehicle.purchase_cost}
                    >
                      Buy
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        setSelectedVehicle(vehicle);
                        setPurchaseType("rent");
                        setConfirmDialogOpen(true);
                      }}
                      disabled={(band.band_balance || 0) < vehicle.rental_daily_cost * 7}
                    >
                      Rent
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Confirm Purchase Dialog */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm {purchaseType === "buy" ? "Purchase" : purchaseType === "lease" ? "Lease" : "Rental"}</DialogTitle>
            <DialogDescription>
              {selectedVehicle && (
                <>
                  You are about to {purchaseType === "buy" ? "purchase" : purchaseType === "lease" ? "lease" : "rent"}{" "}
                  <strong>{selectedVehicle.name}</strong>.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {selectedVehicle && (
            <div className="space-y-4">
              <div className="p-4 bg-muted rounded-lg space-y-2">
                <div className="flex justify-between">
                  <span>Vehicle</span>
                  <span className="font-semibold">{selectedVehicle.name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Capacity</span>
                  <span>{selectedVehicle.capacity_units} units</span>
                </div>
                <div className="flex justify-between">
                  <span>Cost</span>
                  <span className="font-bold text-primary">
                    $
                    {(purchaseType === "buy"
                      ? selectedVehicle.purchase_cost
                      : purchaseType === "lease"
                      ? selectedVehicle.lease_monthly_cost
                      : selectedVehicle.rental_daily_cost * 7
                    ).toLocaleString()}
                    {purchaseType === "rent" && " (7 days)"}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground text-sm">
                  <span>Band Balance After</span>
                  <span>
                    $
                    {(
                      (band.band_balance || 0) -
                      (purchaseType === "buy"
                        ? selectedVehicle.purchase_cost
                        : purchaseType === "lease"
                        ? selectedVehicle.lease_monthly_cost
                        : selectedVehicle.rental_daily_cost * 7)
                    ).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (selectedVehicle) {
                  purchaseVehicleMutation.mutate({
                    vehicleId: selectedVehicle.id,
                    type: purchaseType,
                  });
                }
              }}
              disabled={purchaseVehicleMutation.isPending}
            >
              {purchaseVehicleMutation.isPending ? "Processing..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FMPageScaffold>
  );
}
