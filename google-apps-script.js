
/**
 * ChefHelper HACCP - Google Sheets Backend
 */

function doPost(e) {
  const sheetName = "Registro_Temperature";
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);

  // Crea il foglio se non esiste
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.appendRow([
      "ID Rilevazione", 
      "Data", 
      "Operatore", 
      "Frigorifero", 
      "Temperatura (°C)", 
      "Firma (Base64)",
      "Timestamp Ricezione"
    ]);
    
    // Formattazione
    sheet.getRange(1, 1, 1, 7).setFontWeight("bold").setBackground("#1e3a8a").setFontColor("white");
    sheet.setFrozenRows(1);
  }

  try {
    // Apps Script riceve i dati come stringa se inviati come text/plain per evitare CORS preflight
    const data = JSON.parse(e.postData.contents);
    const readings = data.readings;
    const timestamp = new Date();

    readings.forEach(function(r) {
      sheet.appendRow([
        data.id,
        data.date,
        data.operator,
        r.fridgeName,
        r.temperature,
        data.signature,
        timestamp
      ]);
    });

    return ContentService.createTextOutput(JSON.stringify({ "status": "success" }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ "status": "error", "message": error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  return ContentService.createTextOutput("ChefHelper Backend is Active.");
}
