import { usePetManagement } from "./usePetManagement";
import { PetManagementPanel } from "./PetManagementPanel";

export function PetManagementPreview({userId,profileId}:{userId:string|null;profileId:string|null}) {
  const management=usePetManagement(userId,profileId);
  return <PetManagementPanel key={userId+":"+profileId} {...management}/>;
}
