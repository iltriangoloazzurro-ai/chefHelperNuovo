
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { HACCPLabel, DailyLog } from '../types';

/**
 * Generates a 60x40mm HACCP Label
 */
export const generateLabelPDF = (label: HACCPLabel) => {
  // Format: [width, height] in mm
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [60, 40]
  });

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('ETICHETTA HACCP', 30, 6, { align: 'center' });
  
  doc.setLineWidth(0.1);
  doc.line(5, 8, 55, 8);

  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('PREPARAZIONE:', 5, 11);
  doc.setFont('helvetica', 'bold');
  doc.text(label.ingredient.toUpperCase(), 5, 14);

  // Ingredienti e Allergeni con Word Wrap
  doc.setFontSize(6);
  doc.setFont('helvetica', 'normal');
  doc.text('INGREDIENTI E ALLERGENI:', 5, 18);
  const splitIngredients = doc.splitTextToSize(label.ingredients || 'Nessuno specificato', 50);
  doc.text(splitIngredients, 5, 21);

  // Spazio per le date in fondo
  doc.setLineWidth(0.05);
  doc.line(5, 28, 55, 28);

  doc.setFontSize(6);
  doc.text('DATA PREP:', 5, 31);
  doc.setFont('helvetica', 'bold');
  doc.text(label.prepDate, 5, 34);

  doc.setFont('helvetica', 'normal');
  doc.text('SCADENZA:', 30, 31);
  doc.setFont('helvetica', 'bold');
  doc.text(label.expiryDate, 30, 34);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(5);
  doc.text(`Operatore: ${label.operator || '---'}`, 5, 38);
  
  doc.save(`etichetta_${label.ingredient.replace(/\s+/g, '_')}.pdf`);
};

/**
 * Generates Monthly Temperature Report
 */
export const generateMonthlyReport = (logs: DailyLog[], month: string) => {
  const doc = new jsPDF();
  
  doc.setFontSize(18);
  doc.setTextColor(30, 58, 138); // Blue 900
  doc.text(`Registro Temperature HACCP - ${month}`, 14, 20);
  
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`Generato il: ${new Date().toLocaleDateString('it-IT')}`, 14, 28);

  // Prepariamo i dati: l'ultima colonna è vuota perché verrà disegnata l'immagine nel hook didDrawCell
  const tableData = logs.map(log => {
    const tempSummary = log.readings.map(r => `${r.fridgeName}: ${r.temperature}°C`).join('\n');
    return [
      log.date,
      tempSummary,
      log.operator,
      '' // Spazio per la firma
    ];
  });

  autoTable(doc, {
    startY: 35,
    head: [['Data', 'Rilevazioni', 'Operatore', 'Firma']],
    body: tableData,
    theme: 'grid',
    headStyles: { fillColor: [30, 58, 138], halign: 'center' },
    styles: { 
      fontSize: 9, 
      cellPadding: 3, 
      valign: 'middle',
      minCellHeight: 20 // Altezza minima per contenere bene la firma
    },
    columnStyles: {
      0: { cellWidth: 25 }, // Data
      1: { cellWidth: 'auto' }, // Rilevazioni
      2: { cellWidth: 30 }, // Operatore
      3: { cellWidth: 40 } // Firma
    },
    didDrawCell: (data) => {
      // Se siamo nella colonna "Firma" (indice 3) e nella sezione body
      if (data.section === 'body' && data.column.index === 3) {
        const log = logs[data.row.index];
        if (log && log.signature) {
          const padding = 2;
          const imgWidth = data.cell.width - (padding * 2);
          const imgHeight = data.cell.height - (padding * 2);
          
          try {
            doc.addImage(
              log.signature, 
              'PNG', 
              data.cell.x + padding, 
              data.cell.y + padding, 
              imgWidth, 
              imgHeight
            );
          } catch (e) {
            console.error("Errore inserimento firma nel PDF", e);
          }
        }
      }
    }
  });

  const finalY = (doc as any).lastAutoTable.finalY + 15;
  
  if (finalY < 280) {
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text('Documento generato digitalmente tramite ChefHelper HACCP.', 14, finalY);
  }

  doc.save(`Report_HACCP_${month.replace(/\s+/g, '_')}.pdf`);
};
