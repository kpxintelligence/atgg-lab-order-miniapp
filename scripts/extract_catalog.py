import json
import openpyxl
from pathlib import Path

EXCEL_PATH = Path(
    "/Users/ballbadboy/OpenBot/Shared/Transfers/643874a8-b143-433a-9833-29f84a4c9a73/ATGenes รายการตรวจและราคา -28 พ.ย. 2569-.xlsx"
)
OUT_PATH = Path(__file__).resolve().parent.parent / "src" / "data" / "catalog.json"

CPO_STARTER_GROUPS = {
    "ATG-H09": ["ความงาม / ชะลอวัย", "สูตินรีเวช / มีบุตรยาก"],
    "ATG-H10": ["ความงาม / ชะลอวัย"],
    "ATG-V03": ["ความงาม / ชะลอวัย"],
    "ATG-W03": ["ความงาม / ชะลอวัย"],
    "ATG-W04": ["ความงาม / ชะลอวัย"],
    "ATG-G01": ["ความงาม / ชะลอวัย"],
    "ATG-G06": ["สูตินรีเวช / มีบุตรยาก"],
    "ATG-G04": ["สูตินรีเวช / มีบุตรยาก"],
    "ATG-H01": ["สูตินรีเวช / มีบุตรยาก"],
    "ATG-C01": ["เวชกรรมทั่วไป"],
    "ATG-H08": ["เวชกรรมทั่วไป"],
    "ATG-T03": ["เวชกรรมทั่วไป"],
    "ATG-T05": ["เวชกรรมทั่วไป"],
    "ATG-A01": ["เวชกรรมทั่วไป"],
    "ATG-S01": ["เวชกรรมทั่วไป"],
    "ATG-G05": ["ทันตกรรม (นำร่องรอบสอง)"],
}

CPO_EXCLUDED_YEAR1 = {
    "ATG-K01": "แผน CPO เสนอตัดโควิดออกในปีแรก",
    "ATG-K02": "แผน CPO เสนอตัดโควิดออกในปีแรก",
    "ATG-K03": "แผน CPO เสนอตัดโควิดออกในปีแรก",
    "ATG-K04": "แผน CPO เสนอตัดโควิดออกในปีแรก",
    "ATG-K05": "แผน CPO เสนอตัดโควิดออกในปีแรก",
    "ATG-G07": "แผน CPO เสนอตัดตรวจ DNA พ่อลูกออกในปีแรก",
    "ATG-G08": "แผน CPO เสนอตัดตรวจ DNA พ่อลูกออกในปีแรก",
    "ATG-C02": "แผน CPO เสนอตัดตรวจสุขภาพนอกสถานที่ออกในปีแรก",
    "ATG-C03": "แผน CPO เสนอตัดตรวจสุขภาพนอกสถานที่ออกในปีแรก",
}


def main():
    wb = openpyxl.load_workbook(EXCEL_PATH, data_only=True)
    ws = wb["สินค้ามีราคา"]

    items = []
    skipped_counts = {}

    for r in range(2, ws.max_row + 1):
        code = ws.cell(r, 1).value
        if not code:
            continue
        status = ws.cell(r, 6).value
        if status != "ปัจจุบัน":
            skipped_counts[status] = skipped_counts.get(status, 0) + 1
            continue

        web_price = ws.cell(r, 3).value
        normal_price = ws.cell(r, 4).value
        line_shop_price = ws.cell(r, 5).value

        # Use exact price from Excel (web price if present, otherwise LINE Shop price)
        price = web_price if web_price is not None else line_shop_price
        price_source = "ราคาเว็บ ATGenes" if web_price is not None else "ราคา LINE Shop @atgenes"

        announced = ws.cell(r, 18).value
        announced_str = str(announced)[:10] if announced is not None else None

        items.append(
            {
                "code": str(code).strip(),
                "nameTh": str(ws.cell(r, 2).value).strip(),
                "nameEn": str(ws.cell(r, 16).value).strip() if ws.cell(r, 16).value else None,
                "price": int(price) if price is not None else None,
                "normalPrice": int(normal_price) if normal_price is not None else None,
                "webPrice": int(web_price) if web_price is not None else None,
                "lineShopPrice": int(line_shop_price) if line_shop_price is not None else None,
                "priceSource": price_source,
                "status": str(status).strip(),
                "category": str(ws.cell(r, 7).value).strip(),
                "type": str(ws.cell(r, 8).value).strip() if ws.cell(r, 8).value else None,
                "priceUnit": str(ws.cell(r, 9).value).strip() if ws.cell(r, 9).value else None,
                "includedTests": str(ws.cell(r, 10).value).strip() if ws.cell(r, 10).value else None,
                "testCount": int(ws.cell(r, 11).value) if ws.cell(r, 11).value is not None else None,
                "specimen": str(ws.cell(r, 12).value).strip() if ws.cell(r, 12).value else None,
                "turnaroundTime": str(ws.cell(r, 13).value).strip() if ws.cell(r, 13).value else None,
                "labMenuCode": str(ws.cell(r, 15).value).strip() if ws.cell(r, 15).value else None,
                "notes": str(ws.cell(r, 17).value).strip() if ws.cell(r, 17).value else None,
                "announcedDate": announced_str,
                "cpoStarterGroups": CPO_STARTER_GROUPS.get(str(code).strip(), []),
                "cpoExclusionNote": CPO_EXCLUDED_YEAR1.get(str(code).strip()),
            }
        )

    payload = {
        "sourceFile": EXCEL_PATH.name,
        "extractedAsOf": "28 พ.ย. 2569",
        "priceDisclaimer": "ราคาขายปลีกอ้างอิงจาก atgenes.com และ LINE Shop @atgenes (ดึง 28 พ.ย. 2569) ยังไม่ใช่ราคาส่งสำหรับคลินิก",
        "totalActiveItems": len(items),
        "excludedByStatus": skipped_counts,
        "items": items,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(items)} active items to {OUT_PATH}")
    print(f"Skipped non-active items: {skipped_counts}")


if __name__ == "__main__":
    main()
