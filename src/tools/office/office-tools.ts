// =============================================================================
// OFFICE TOOLS
// Tools for interacting with Microsoft Office documents (Word, Excel, PowerPoint)
// =============================================================================

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { Tool, PermissionLevel, ToolResult } from '../../core/types';

/**
 * Helper to open a file in its default application
 */
function openFile(filePath: string): void {
  const platform = process.platform;
  if (platform === 'win32') {
    execSync(`start "" "${filePath}"`, { windowsHide: true, stdio: 'ignore' });
  } else if (platform === 'darwin') {
    execSync(`open "${filePath}"`, { windowsHide: true, stdio: 'ignore' });
  } else {
    execSync(`xdg-open "${filePath}"`, { windowsHide: true, stdio: 'ignore' });
  }
}

// ---------------------------------------------------------------------------
// Tool: office.open
// ---------------------------------------------------------------------------
export class OfficeOpenTool implements Tool {
  name = 'office.open';
  description = 'Open a Word, Excel, or PowerPoint file in its default application';
  category = 'office';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to the Office document to open',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const filePath = path.resolve(params.path as string);

    if (!fs.existsSync(filePath)) {
      return { success: false, error: `File not found: ${filePath}` };
    }

    try {
      openFile(filePath);
      return {
        success: true,
        data: { opened: filePath, extension: path.extname(filePath) },
      };
    } catch (error) {
      return { success: false, error: `Failed to open file: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: office.create_word
// ---------------------------------------------------------------------------
export class OfficeCreateWordTool implements Tool {
  name = 'office.create_word';
  description = 'Create a new Word document (.docx) with content';
  category = 'office';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path for the new .docx file',
      required: true,
    },
    {
      name: 'content',
      type: 'string' as const,
      description: 'Text content for the document',
      required: true,
    },
    {
      name: 'title',
      type: 'string' as const,
      description: 'Document title',
      required: false,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const filePath = path.resolve(params.path as string);
    const content = params.content as string;
    const title = params.title as string | undefined;

    // Ensure .docx extension
    const finalPath = filePath.endsWith('.docx') ? filePath : `${filePath}.docx`;

    try {
      const dir = path.dirname(finalPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Create a minimal .docx file using raw XML (no external library needed)
      const docXml = createMinimalDocx(content, title);
      fs.writeFileSync(finalPath, docXml);

      return {
        success: true,
        data: { path: finalPath, title: title || path.basename(finalPath) },
      };
    } catch (error) {
      return { success: false, error: `Failed to create Word document: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: office.create_excel
// ---------------------------------------------------------------------------
export class OfficeCreateExcelTool implements Tool {
  name = 'office.create_excel';
  description = 'Create a new Excel spreadsheet (.xlsx) with data';
  category = 'office';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path for the new .xlsx file',
      required: true,
    },
    {
      name: 'headers',
      type: 'array' as const,
      description: 'Column headers for the spreadsheet',
      required: true,
    },
    {
      name: 'rows',
      type: 'array' as const,
      description: 'Array of row arrays (each inner array is a row)',
      required: false,
      default: [],
    },
    {
      name: 'sheetName',
      type: 'string' as const,
      description: 'Name of the worksheet',
      required: false,
      default: 'Sheet1',
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const filePath = path.resolve(params.path as string);
    const headers = params.headers as string[];
    const rows = (params.rows as string[][]) || [];
    const sheetName = (params.sheetName as string) || 'Sheet1';

    const finalPath = filePath.endsWith('.xlsx') ? filePath : `${filePath}.xlsx`;

    try {
      const dir = path.dirname(finalPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      // Create a minimal .xlsx file
      const xlsxBuffer = createMinimalXlsx(headers, rows, sheetName);
      fs.writeFileSync(finalPath, xlsxBuffer);

      return {
        success: true,
        data: { path: finalPath, headers, rowCount: rows.length, sheetName },
      };
    } catch (error) {
      return { success: false, error: `Failed to create Excel file: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: office.create_powerpoint
// ---------------------------------------------------------------------------
export class OfficeCreatePowerpointTool implements Tool {
  name = 'office.create_powerpoint';
  description = 'Create a new PowerPoint presentation (.pptx) with slides';
  category = 'office';
  permissionLevel = PermissionLevel.MEDIUM;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path for the new .pptx file',
      required: true,
    },
    {
      name: 'slides',
      type: 'array' as const,
      description: 'Array of slide objects with title and content',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const filePath = path.resolve(params.path as string);
    const slides = params.slides as Array<{ title: string; content: string }>;

    const finalPath = filePath.endsWith('.pptx') ? filePath : `${filePath}.pptx`;

    try {
      const dir = path.dirname(finalPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      const pptxBuffer = createMinimalPptx(slides);
      fs.writeFileSync(finalPath, pptxBuffer);

      return {
        success: true,
        data: { path: finalPath, slideCount: slides.length },
      };
    } catch (error) {
      return { success: false, error: `Failed to create PowerPoint: ${String(error)}` };
    }
  }
}

// ---------------------------------------------------------------------------
// Tool: office.read_doc_info
// ---------------------------------------------------------------------------
export class OfficeReadDocInfoTool implements Tool {
  name = 'office.read_doc_info';
  description = 'Read basic information about an Office document (size, type, modified date)';
  category = 'office';
  permissionLevel = PermissionLevel.LOW;

  parameters = [
    {
      name: 'path',
      type: 'string' as const,
      description: 'Path to the Office document',
      required: true,
    },
  ];

  async execute(params: Record<string, unknown>): Promise<ToolResult> {
    const filePath = path.resolve(params.path as string);

    if (!fs.existsSync(filePath)) {
      return { success: false, error: `File not found: ${filePath}` };
    }

    const stat = fs.statSync(filePath);
    const ext = path.extname(filePath).toLowerCase();

    const typeMap: Record<string, string> = {
      '.docx': 'Word Document',
      '.doc': 'Word Document (legacy)',
      '.xlsx': 'Excel Spreadsheet',
      '.xls': 'Excel Spreadsheet (legacy)',
      '.pptx': 'PowerPoint Presentation',
      '.ppt': 'PowerPoint Presentation (legacy)',
      '.pdf': 'PDF Document',
      '.csv': 'CSV File',
      '.txt': 'Text File',
    };

    return {
      success: true,
      data: {
        path: filePath,
        name: path.basename(filePath),
        type: typeMap[ext] || 'Unknown',
        extension: ext,
        size: stat.size,
        sizeFormatted: formatBytes(stat.size),
        created: stat.birthtime,
        modified: stat.mtime,
      },
    };
  }
}

// ---------------------------------------------------------------------------
// Minimal document creation helpers (no external library needed)
// ---------------------------------------------------------------------------

/**
 * Create a minimal .docx file (ZIP containing XML)
 */
function createMinimalDocx(content: string, title?: string): Buffer {
  // .docx is a ZIP file with XML inside
  // For a minimal valid .docx, we use a pre-built template approach
  const AdmZip = require('adm-zip');
  const zip = new AdmZip();

  // Content types
  zip.addFile('[Content_Types].xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`));

  // Relationships
  zip.addFile('_rels/.rels', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`));

  // Word relationships
  zip.addFile('word/_rels/document.xml.rels', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>`));

  // Document content
  const paragraphs = content.split('\n').map((line) => {
    const escapedLine = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<w:p><w:r><w:t xml:space="preserve">${escapedLine}</w:t></w:r></w:p>`;
  }).join('');

  const titlePara = title
    ? `<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</w:t></w:r></w:p>`
    : '';

  zip.addFile('word/document.xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${titlePara}
    ${paragraphs}
  </w:body>
</w:document>`));

  return zip.toBuffer();
}

/**
 * Create a minimal .xlsx file
 */
function createMinimalXlsx(headers: string[], rows: string[][], sheetName: string): Buffer {
  const AdmZip = require('adm-zip');
  const zip = new AdmZip();

  // Content types
  zip.addFile('[Content_Types].xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`));

  // Relationships
  zip.addFile('_rels/.rels', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`));

  // Workbook
  zip.addFile('xl/workbook.xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${sheetName}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`));

  zip.addFile('xl/_rels/workbook.xml.rels', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`));

  // Styles
  zip.addFile('xl/styles.xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>
</styleSheet>`));

  // Build worksheet XML
  const allRows = [headers, ...rows];
  const sheetRows = allRows.map((row, rowIdx) => {
    const cells = row.map((cell, colIdx) => {
      const colLetter = String.fromCharCode(65 + colIdx); // A, B, C...
      const escapedCell = String(cell).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<c r="${colLetter}${rowIdx + 1}" t="inlineStr"><is><t>${escapedCell}</t></is></c>`;
    }).join('');
    return `<row r="${rowIdx + 1}">${cells}</row>`;
  }).join('');

  zip.addFile('xl/worksheets/sheet1.xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${sheetRows}</sheetData>
</worksheet>`));

  return zip.toBuffer();
}

/**
 * Create a minimal .pptx file
 */
function createMinimalPptx(slides: Array<{ title: string; content: string }>): Buffer {
  const AdmZip = require('adm-zip');
  const zip = new AdmZip();

  // Content types
  zip.addFile('[Content_Types].xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
</Types>`));

  // Root relationships
  zip.addFile('_rels/.rels', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`));

  // Presentation
  const slideIds = slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 1}"/>`).join('');
  zip.addFile('ppt/presentation.xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst>
    <p:sldMasterId id="2147483648" r:id="rId${slides.length + 1}"/>
  </p:sldMasterIdLst>
  <p:sldIdLst>${slideIds}</p:sldIdLst>
  <p:sldSz cx="9144000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`));

  zip.addFile('ppt/_rels/presentation.xml.rels', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${slides.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('\n  ')}
  <Relationship Id="rId${slides.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
</Relationships>`));

  // Create each slide
  slides.forEach((slide, i) => {
    const slideNum = i + 1;
    const titleEsc = slide.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const contentEsc = slide.content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    zip.addFile(`ppt/slides/slide${slideNum}.xml`, Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name="Title"/><p:cNvGrpSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="457200" y="274638"/><a:ext cx="8229600" cy="1143000"/></a:xfrm></p:spPr>
        <p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en-US" sz="2800" b="1"/><a:t>${titleEsc}</a:t></a:r></a:p></p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Content"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="457200" y="1600200"/><a:ext cx="8229600" cy="4525963"/></a:xfrm></p:spPr>
        <p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en-US" sz="1800"/><a:t>${contentEsc}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`));

    zip.addFile(`ppt/slides/_rels/slide${slideNum}.xml.rels`, Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`));
  });

  // Slide layout
  zip.addFile('ppt/slideLayouts/slideLayout1.xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="titleOnly">
  <p:cSld name="Title Only"/>
</p:sldLayout>`));

  zip.addFile('ppt/slideLayouts/_rels/slideLayout1.xml.rels', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`));

  // Slide master
  zip.addFile('ppt/slideMasters/slideMaster1.xml', Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld name="Slide Master"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`));

  return zip.toBuffer();
}

/**
 * Format bytes to human-readable
 */
function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * Create all Office tools
 */
export function createOfficeTools(): Tool[] {
  return [
    new OfficeOpenTool(),
    new OfficeCreateWordTool(),
    new OfficeCreateExcelTool(),
    new OfficeCreatePowerpointTool(),
    new OfficeReadDocInfoTool(),
  ];
}
