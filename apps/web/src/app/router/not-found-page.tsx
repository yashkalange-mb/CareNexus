import { Compass, RotateCw, TriangleAlert } from 'lucide-react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Brand } from '@/components/common/brand';
import { Button } from '@/components/ui/button';

function Centered({
  icon,
  overline,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  overline: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16 text-center">
      <span className="mb-5 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5" aria-hidden>
        {icon}
      </span>
      <p className="type-overline text-primary">{overline}</p>
      <h1 className="type-page-title mt-2">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{description}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <Centered
      icon={<Compass />}
      overline="Page not found"
      title="We couldn't find that page"
      description="The address may be mistyped, or the page has moved. Nothing has been changed."
    >
      <Button asChild>
        <Link to="/">Go to your home page</Link>
      </Button>
    </Centered>
  );
}

/**
 * Router-level error element: catches render errors outside the shell's boundary and failed lazy-chunk loads
 * (e.g. after a deployment replaced the assets). Never shows the raw error.
 */
export function RouteErrorPage() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="min-h-dvh bg-background">
      <div className="px-5 py-4 sm:px-8">
        <Brand />
      </div>
      {notFound ? (
        <NotFoundPage />
      ) : (
        <Centered
          icon={<TriangleAlert />}
          overline="Something went wrong"
          title="This page couldn't be displayed"
          description="An unexpected problem stopped the page from loading. Reloading usually fixes it. If it keeps happening, contact support."
        >
          <Button onClick={() => window.location.reload()}>
            <RotateCw aria-hidden />
            Reload page
          </Button>
          <Button asChild variant="outline">
            <a href="/">Go to your home page</a>
          </Button>
        </Centered>
      )}
    </div>
  );
}
