import { cn } from "cn";

function orgInitial(name: string): string {
  const first = Array.from(name.trim())[0];
  return first ? first.toLocaleUpperCase() : "?";
}

/** Show the uploaded team avatar as a rounded square (people are circles). Fall back to a solid rounded square with a contrasting initial. */
export function OrgAvatar({
  name,
  logo,
  className,
}: {
  orgId?: string;
  name: string;
  logo?: string | null;
  className?: string;
}) {
  if (logo) {
    return (
      // This small data URL image bypasses next/image optimization.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logo} alt="" aria-hidden className={cn("size-9 shrink-0 rounded-md bg-muted object-cover", className)} />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-md bg-foreground text-sm font-semibold text-background",
        className,
      )}
    >
      {orgInitial(name)}
    </span>
  );
}
