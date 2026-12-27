// unknownGamePopup.ts -- asks for an issue when the script runs on a host that is
// no known game. index.ts hands it to game/ConfigHelper.ts.

import { fillHHPopUp } from "./HHPopup";

export function showUnknownGamePopup(hostname: string): void {
    const gameID = $('body[page][id]').attr('id');
    fillHHPopUp("unknownURL","Game URL unknown",'<p>This HH URL is unknown to the script.<br>To add it please open an issue in <a href="https://github.com/OldRon1977/HHauto/issues" target="_blank">Github</a> with following informations : <br>Hostname : '+hostname+'<br>gameID : '+gameID+'<br>You can also use this direct link : <a  target="_blank" href="https://github.com/OldRon1977/HHauto/issues/new?template=enhancement_request.md&title=Support%20for%20'+hostname+'&body=Please%20add%20new%20URL%20with%20these%20infos%20%3A%20%0A-%20hostname%20%3A%20'+hostname+'%0A-%20gameID%20%3A%20'+gameID+'%0AThanks">Github issue</a></p>');
}
