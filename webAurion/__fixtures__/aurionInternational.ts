// Pages WebAurion « Mes expériences internationales » (ISEN Ouest, en français),
// raccourcies : mêmes structures, listes d'options réduites, sans scripts.

const line = (label: string, required: boolean, control: string) =>
    `<div class="ligne Container100 Flex FlexWrap avec-ligne-separation"><div class="colonne1 Container25"><div><label class="ev_libelle"><span class="ev_libelle">${label} </span></label>${
        required
            ? '<span style="color: red; font-weight: bold;"> * </span>'
            : ""
    }</div></div><div class="colonne2 Container75">${control}</div></div>`;

const select = (id: string, options: [string, string][]) =>
    `<div id="form:tabPanelPrincipalFormulaireSupport:${id}" class="ui-selectonemenu composant-type-selectonemenu"><div class="ui-helper-hidden-accessible"><input id="form:tabPanelPrincipalFormulaireSupport:${id}_focus" name="form:tabPanelPrincipalFormulaireSupport:${id}_focus" type="text"></div><div class="ui-helper-hidden-accessible"><select id="form:tabPanelPrincipalFormulaireSupport:${id}_input" name="form:tabPanelPrincipalFormulaireSupport:${id}_input" tabindex="-1"><option value="" selected="selected"></option>${options
        .map(([value, label]) => `<option value="${value}">${label} </option>`)
        .join("")}</select></div></div>`;

const calendar = (id: string) =>
    `<span id="form:tabPanelPrincipalFormulaireSupport:${id}" class="ui-calendar"><input id="form:tabPanelPrincipalFormulaireSupport:${id}_input" name="form:tabPanelPrincipalFormulaireSupport:${id}_input" type="text" aria-required="true" class="ui-inputfield hasDatepicker"></span>`;

const separator = (id: string, text: string) =>
    `<div class="ligne Container100 Flex FlexWrap NoIndent"><div class="Container100"><div id="form:tabPanelPrincipalFormulaireSupport:${id}" class="composant-separateur-bandeau"><span class="composant-separateur-text">${text}</span></div></div></div>`;

// « Saisir une période FISE » (FormulaireEvenement.xhtml)
export const INTERNATIONAL_FORM_PAGE = `<html lang="fr"><body><form id="form" name="form" method="post" action="/webAurion/faces/FormulaireEvenement.xhtml">
<input type="hidden" name="form" value="form">
<input id="form:largeurDivCenter" type="hidden" name="form:largeurDivCenter" value="2580"><input id="form:idInit" type="hidden" name="form:idInit" value="webscolaapp.FormulaireEvenement_-2916454483022477734">
<div id="form:messages" class="ui-messages ui-widget" aria-live="polite"></div>
<div class="formulaire pas-en-lecture id_form_1791628"><div class="div-grille-composants">
${line(
    "Mon campus",
    true,
    select("composant_0_0", [
        ["831259", "BREST"],
        ["3358783", "NANTES"],
        ["3358784", "RENNES"]
    ])
)}
${line("Responsable Yncréa Ouest", true, select("composant_0_1", [["7026900", "7026900 - MORIN - Elisabeth"]]))}
${separator("composant_0_2", "Dates")}
${line("Début", true, calendar("composant_0_3"))}
${line("Fin", true, calendar("composant_0_4"))}
${line("Durée (en semaines)", true, '<input id="form:tabPanelPrincipalFormulaireSupport:composant_0_5" name="form:tabPanelPrincipalFormulaireSupport:composant_0_5" type="text" aria-required="true" class="ui-inputfield ui-inputtext">')}
${separator("composant_0_6", "Description")}
${line("Détails sur l'expérience", true, '<textarea id="form:tabPanelPrincipalFormulaireSupport:composant_0_7" name="form:tabPanelPrincipalFormulaireSupport:composant_0_7" cols="20" rows="5" aria-required="true" class="ui-inputtextarea composant-type-text"></textarea>')}
${line("Site Web", false, '<input id="form:tabPanelPrincipalFormulaireSupport:composant_0_8" name="form:tabPanelPrincipalFormulaireSupport:composant_0_8" type="text" maxlength="200" class="ui-inputfield ui-inputtext composant-type-string">')}
${line(
    "Dans quel cadre ?",
    true,
    select("composant_0_9", [
        ["298300", "Stage M1"],
        ["5313367", "S8 Académique"]
    ])
)}
${line(
    "Pays",
    true,
    select("composant_0_10", [
        ["97217", "Irlande"],
        ["127369", "Japon"]
    ])
)}
${separator("composant_0_11", "Commentaire du responsable Yncréa Ouest")}
${line("Commentaire", false, '<span style="white-space: pre-wrap">-</span>')}
${line(
    "Type de justificatif",
    false,
    select("composant_0_13", [
        ["298361", "Convention de stage"],
        ["298383", "Contrat de travail"]
    ])
)}
</div></div><input type="hidden" id="form:tabPanelPrincipalFormulaireSupport_activeIndex" name="form:tabPanelPrincipalFormulaireSupport_activeIndex" value="0">
<div class="cBaseForm"><div id="form:docUpload" class="ui-datatable"><table><tbody id="form:docUpload_data"><tr data-ri="0"><td><span style="color: #27aae1">Justificatif (convention, contrat, attestation des hôtes, bulletin de notes...) </span></td><td><div><div id="form:docUpload:0:ajouterDocument" class="ui-fileupload ui-widget"><span class="ui-button ui-fileupload-choose"><span class="ui-button-text ui-c">Ajouter...</span><input type="file" id="form:docUpload:0:ajouterDocument_input" name="form:docUpload:0:ajouterDocument_input"></span></div></div></td></tr></tbody></table></div></div>
<div id="form:footerToolBar" class="barFooter inhertWidth"><button id="form:j_idt218" name="form:j_idt218" class="ui-button GreenButton" type="submit"><span class="ui-button-icon-left ui-icon ui-c fa fa-check White"></span><span class="ui-button-text ui-c">Valider ma saisie</span></button><button id="form:j_idt219" name="form:j_idt219" class="ui-button GrayButton" type="submit"><span class="ui-button-icon-left ui-icon ui-c fa fa-ban"></span><span class="ui-button-text ui-c">Annuler</span></button></div>
<input type="hidden" name="javax.faces.ViewState" id="j_id1:javax.faces.ViewState:0" value="-8813995093873950709:-7642958272547270056">
</form></body></html>`;

const HEAD = `<thead><tr role="row"><th class="ui-state-default"><span class="ui-column-title">Cadre</span></th><th><span class="ui-column-title">Pays</span></th><th><span class="ui-column-title">Durée (en semaines)</span></th><th><span class="ui-column-title">Période</span></th><th><span class="ui-column-title">Acceptée</span></th><th><span class="ui-column-title">Validée</span></th><th colspan="2"><span class="ui-column-title">Documents</span></th><th class="colBouton colModifierConsulter"><span class="ui-column-title"></span></th></tr></thead>`;

const listPage = (body: string) =>
    `<html lang="fr"><body><form id="form" name="form" method="post" action="/webAurion/faces/ChoixEvenementDUnFormulaire.xhtml"><input type="hidden" name="form" value="form"><div class="choixListe Container100 Card"><div id="form:j_idt181" class="ui-datatable tableFavoriClass ui-datatable-reflow"><div class="ui-datatable-tablewrapper"><table role="grid">${HEAD}<tbody id="form:j_idt181_data" class="ui-datatable-data">${body}</tbody></table></div></div></div><input type="hidden" name="javax.faces.ViewState" value="1:2"></form></body></html>`;

// « Mes périodes FISE » sans période (page réelle)
export const INTERNATIONAL_EMPTY_LIST_PAGE = listPage(
    '<tr class="ui-widget-content ui-datatable-empty-message"><td colspan="9">Aucun enregistrement</td></tr>'
);

// Lignes construites sur le même tableau (mode « reflow » : titre répété dans chaque cellule)
const cell = (title: string, content: string) =>
    `<td role="gridcell"><span class="ui-column-title">${title}</span>${content}</td>`;

export const INTERNATIONAL_LIST_PAGE = listPage(
    `<tr data-ri="0" data-rk="501" class="ui-widget-content">${cell("Cadre", "Stage M1")}${cell("Pays", "Irlande")}${cell("Durée (en semaines)", "12")}${cell("Période", "02/06/2026 - 29/08/2026")}${cell("Acceptée", "Oui")}${cell("Validée", '<i class="fa fa-check"></i>')}<td></td>${cell("Documents", "Convention de stage")}<td><button name="form:j_idt181:0:j_idt209" type="submit"><span class="ui-icon fa fa-eye"></span><span>Consulter</span></button></td></tr>` +
        `<tr data-ri="1" class="ui-widget-content">${cell("Cadre", "S8 Académique")}${cell("Pays", "Japon")}${cell("Durée (en semaines)", "18")}${cell("Période", "26/01/2027 - 31/05/2027")}${cell("Acceptée", "")}${cell("Validée", "Non")}<td></td>${cell("Documents", "")}<td></td></tr>`
);
