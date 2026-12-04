import { AppearancePicker } from "@/components/AppearancePicker";
import { SettingsPage, SettingsSection } from "@/components/SettingsSection";

export default function AppearanceSettingsPage() {
	return (
		<SettingsPage title="Appearance">
			<SettingsSection
				title="Look"
				description="How seikatsu looks on this device. Other devices keep their own."
			>
				<AppearancePicker />
			</SettingsSection>
		</SettingsPage>
	);
}
