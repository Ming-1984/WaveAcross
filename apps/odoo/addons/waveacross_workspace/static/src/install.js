import { Component, onWillStart, proxy } from "@odoo/owl";
import { isDisplayStandalone } from "@web/core/browser/feature_detection";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";

class InstallMemberApp extends Component {
    static template = "waveacross_workspace.InstallMemberApp";

    setup() {
        this.pwa = useService("pwa");
        this.state = proxy({ hidden: isDisplayStandalone() });
        this.earlyPrompt = document.getElementById("wa-app-manifest")?.installPrompt;
        onWillStart(async () => {
            if (!this.state.hidden && this.pwa.isSupportedOnBrowser) {
                // Keep the install decision separate from the Odoo backend (/odoo).
                try {
                    this.pwa.startUrl = (await this.pwa.getManifest()).start_url;
                } catch {
                    this.state.hidden = true;
                }
            }
        });
    }

    install() {
        this.state.hidden = true;
        return this.pwa.isAvailable ? this.pwa.show() : this.earlyPrompt.prompt();
    }
}

registry.category("public_components").add("waveacross_workspace.InstallMemberApp", InstallMemberApp);
