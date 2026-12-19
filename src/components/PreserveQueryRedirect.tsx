import { Navigate, parsePath, useLocation } from "react-router-dom";

/** Canonicalize a legacy route without discarding a filter, anchor, or history position. */
export function PreserveQueryRedirect({ to }: { to: string }) {
  const { search, hash } = useLocation();
  const target = parsePath(to);
  return <Navigate to={{ pathname: target.pathname, search: target.search ?? search, hash: target.hash ?? hash }} replace />;
}
