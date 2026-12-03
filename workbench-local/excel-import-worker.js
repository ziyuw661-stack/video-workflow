'use strict';
importScripts('/vendor/read-excel-file-9.3.20.min.js');

self.onmessage = async ({ data }) => {
  try {
    const sheets = await self.readXlsxFile(new Blob([data]));
    const rows = sheets.find(sheet => sheet.data.length)?.data;
    if (!rows) throw new Error('Excel 文件没有可读数据。');
    if (rows.length > 10001 || rows.some(row => row.length > 150)) throw new Error('Excel 导入最多支持 10000 条记录和 150 列。');
    const text = rows.map(row => row.map(cell => {
      const value = cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? '');
      return '"' + value.replace(/"/g, '""') + '"';
    }).join('\t')).join('\n');
    self.postMessage({ text });
  } catch (error) {
    self.postMessage({ error: error.message || '无法读取 Excel 文件。' });
  }
};
