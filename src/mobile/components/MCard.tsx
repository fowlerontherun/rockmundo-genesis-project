import { uiV2Class } from "@/config/uiV2";
import { forwardRef, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";

interface MCardProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title?: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  right?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
}

export const MCard = forwardRef<HTMLDivElement, MCardProps>(
  ({ title, subtitle, icon, right, chevron, onPress, className, children, ...rest }, ref) => {
    const clickable = !!onPress;
    return (
      <div
        ref={ref}
        role={clickable ? "button" : undefined}
        tabIndex={clickable ? 0 : undefined}
        onClick={uiV2Class && clickable ? event => { if (event.target instanceof Element && event.target !== event.currentTarget && event.target.closest("button,a,input,select,textarea,[role=button],[role=link]") !== event.currentTarget && event.target.closest("button,a,input,select,textarea,[role=button],[role=link]")) return; onPress?.(); } : onPress}
        onKeyDown={(e) => {
          if (clickable && (!uiV2Class || e.target === e.currentTarget) && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onPress?.();
          }
        }}
        className={cn(
          "rm-mcard p-4 flex flex-col gap-2 active:scale-[0.99] transition-transform",
          uiV2Class && "rm-game-panel min-w-0 p-2.5 motion-reduce:transform-none",
          clickable && "cursor-pointer",
          className,
        )}
        {...rest}
      >
        {(title || icon || right || chevron) && (
          <div className={uiV2Class ? "rm-mobile-card-row flex min-w-0 items-center gap-2" : "flex items-center gap-3"}>
            {icon && (
              <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                {icon}
              </div>
            )}
            <div className="flex-1 min-w-0">
              {title && <div className={uiV2Class ? "font-semibold text-sm leading-tight [overflow-wrap:anywhere]" : "font-semibold text-[15px] leading-tight truncate"}>{title}</div>}
              {subtitle && (
                <div className={uiV2Class ? "text-xs text-muted-foreground leading-snug [overflow-wrap:anywhere] mt-0.5" : "text-[12px] text-muted-foreground leading-tight truncate mt-0.5"}>
                  {subtitle}
                </div>
              )}
            </div>
            {uiV2Class && right ? <div className="rm-mobile-card-meta min-w-0 max-w-full">{right}</div> : right}
            {chevron && <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />}
          </div>
        )}
        {children}
      </div>
    );
  },
);
MCard.displayName = "MCard";
