import { redirect } from "next/navigation";

// O proxy já redireciona; isto cobre o caso em que ele não roda (ex.: testes).
export default function Home() {
  redirect("/vault");
}
