import { redirect } from "next/navigation";

export default function ArticleRootRedirect() {
  redirect("/latest-news-list");
}

