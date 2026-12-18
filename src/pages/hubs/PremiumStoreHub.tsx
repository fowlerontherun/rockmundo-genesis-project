import { Navigate, useLocation } from "react-router-dom";

// Keep legacy premium-store entry links working without a second store hub.
export default function PremiumStoreHub() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/shop", search, hash }} replace />;
}
