import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { rememberPrerenderedProduct } from "@/lib/catalog-route";

export const getRouter = () => {
  const queryClient = new QueryClient();
  rememberPrerenderedProduct();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    trailingSlash: "preserve",
  });

  return router;
};
