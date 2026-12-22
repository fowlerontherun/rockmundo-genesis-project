import "@/components/fm/ui-v2.css";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { ArtworkImage } from "@/components/game-art/GameArtwork";
import { uiV2Class } from "@/config/uiV2";
import { useAuth } from "@/hooks/use-auth-context";

const NotFound = () => {
  const { user } = useAuth();

  if (uiV2Class) {
    return (
      <section aria-labelledby="missing-title" className="rm-ui-v2 grid min-h-[65svh] place-items-center bg-background p-4 text-foreground">
        <div className="grid w-full max-w-3xl overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-lg sm:grid-cols-2">
          <ArtworkImage placeholder={<div aria-hidden="true" className="hidden bg-muted sm:block" />} scene="city" sizes="(min-width: 640px) 384px, 100vw" className="h-44 w-full object-cover sm:h-full" />
          <div className="space-y-5 p-6 sm:p-9">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">RockMundo / 404</p>
            <h1 id="missing-title" className="text-3xl font-bold">Page not found</h1>
            <p className="text-sm leading-6 text-muted-foreground">This link may be out of date. You can continue from {user ? "your dashboard" : "the home page"}.</p>
            <Link replace to={user ? "/home" : "/"} className="inline-flex min-h-11 items-center gap-3 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
              {user ? "Go to dashboard" : "Return to home"} <ArrowRight aria-hidden="true" size={16} />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-gray-600">Oops! Page not found</p>
        <a href="/" className="text-blue-500 underline hover:text-blue-700">
          Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
