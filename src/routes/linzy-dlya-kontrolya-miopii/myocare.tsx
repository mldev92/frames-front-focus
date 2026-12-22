import { createFileRoute } from "@tanstack/react-router";
import { MyopiaLensDetail } from "@/components/pages/MyopiaBrandPage";
import { getMyopiaDetailModel, myopiaDetailHead } from "@/lib/myopia-lenses";

const model = getMyopiaDetailModel("myocare");

export const Route = createFileRoute("/linzy-dlya-kontrolya-miopii/myocare")({
  head: () => myopiaDetailHead(model),
  component: () => <MyopiaLensDetail model={model} />,
});
