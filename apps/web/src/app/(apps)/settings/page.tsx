import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SettingsIndex } from "@/components/SettingsNav";

/** Phones open Settings on its list of pages; a desktop goes on to Account (SettingsIndex). */
export default async function SettingsPage() {
	const session = await auth();
	if (!session?.user?.id) redirect("/");
	const { name = null, email = null, image = null } = session.user;
	return (
		<div className="max-w-3xl pt-6 pb-8 max-md:pb-28">
			<h1 className="title-large mb-6">Settings</h1>
			<SettingsIndex user={{ name, email, image }} />
		</div>
	);
}
