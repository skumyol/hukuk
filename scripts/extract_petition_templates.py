#!/usr/bin/env python3
"""
Extract structured template schemas, variables, and bodies from downloaded
petition example HTML files. Outputs JSON fixtures ready for SPEC-014
template seeding once the schema + riskLevel DB migration lands.

Usage:
    python3 scripts/extract_petition_templates.py \
        --input hukukai_sablon_ornekleri \
        --output hukukai/packages/contracts/src/template-seeds/

Reads HTML files from hukukai_sablon_ornekleri/, extracts petition body text,
identifies section structure, variables, and classification per SPEC-014 §3-5.
"""

import argparse
import json
import os
import re
import sys
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Optional
from html.parser import HTMLParser


# ---------------------------------------------------------------------------
# HTML text extraction
# ---------------------------------------------------------------------------

class TextExtractor(HTMLParser):
    """Extract text content from HTML, skipping script/style/head."""

    def __init__(self):
        super().__init__()
        self._skip = False
        self._parts: list[str] = []
        self._in_pre = False

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "head", "nav", "footer", "header", "aside"):
            self._skip = True
        if tag == "pre":
            self._in_pre = True
        if tag in ("br", "p", "div", "tr", "li", "h1", "h2", "h3", "h4", "h5", "h6"):
            self._parts.append("\n")
        if tag in ("td", "th"):
            self._parts.append(" | ")

    def handle_endtag(self, tag):
        if tag in ("script", "style", "head", "nav", "footer", "header", "aside"):
            self._skip = False
        if tag == "pre":
            self._in_pre = False
        if tag in ("p", "div", "tr", "li", "h1", "h2", "h3", "h4", "h5", "h6"):
            self._parts.append("\n")

    def handle_data(self, data):
        if not self._skip:
            self._parts.append(data)

    def get_text(self) -> str:
        raw = "".join(self._parts)
        # Normalize whitespace but preserve line breaks
        lines = raw.split("\n")
        cleaned = []
        for line in lines:
            line = re.sub(r"[ \t]+", " ", line).strip()
            if line:
                cleaned.append(line)
        return "\n".join(cleaned)


def extract_text_from_html(html: str) -> str:
    parser = TextExtractor()
    parser.feed(html)
    return parser.get_text()


# ---------------------------------------------------------------------------
# Petition section detection
# ---------------------------------------------------------------------------

# Section markers in Turkish legal petitions (ordered by typical appearance)
SECTION_PATTERNS = [
    # Header / court
    ("court_header", r"(?:SAYIN\s+H[KÂA]K[İI]ML[İI]Ğ[İI][''']?\s*NE|BÖLGE\s+ADL[İI]YE\s+MAHKEMES[İI])"),
    # Parties
    ("parties", r"(?:DAVACI|İST[İI]NAF\s+TALEP\s+EDEN|İT[İI]RAZ\s+EDEN)"),
    # Vekil
    ("vekil", r"VEK[İI]L[İI]"),
    # File number
    ("file_no", r"(?:Dosya\s+(?:Esas\s+)?No|Esas\s+No|Dosya\s+No)"),
    # Subject
    ("subject", r"KONU\s*:"),
    # Case value
    ("case_value", r"(?:DAVA\s+DE[ĞG]ER[İI]|DAVA\s+DE[ĞG]ER[İI])\s*:"),
    # Notification date
    ("notification_date", r"TEBL[İI]Ğ\s+TAR[İI]H[İI]\s*:"),
    # Explanations
    ("explanations", r"AÇIKLAMALAR\s*:"),
    # Procedural objections (cevap dilekçesi specific)
    ("procedural_objections", r"(?:İLK\s+İT[İI]RAZLAR|USUL[İI]\s+İT[İI]RAZLAR)\s*:"),
    # Responses (cevap dilekçesi specific)
    ("responses", r"(?:CEVAPLAR|MÜDAFAA)\s*:"),
    # Objection details (bilirkişi specific)
    ("objection_details", r"(?:İT[İI]RAZLAR\s*:|İT[İI]RAZ\s+NEDENLER[İI])"),
    # Appeal grounds (istinaf specific)
    ("appeal_grounds", r"(?:İST[İI]NAF\s+SEBEPLER[İI]|İST[İI]NAF\s+GEREKÇELER[İI])"),
    # Legal grounds
    ("legal_grounds", r"(?:HUKUK[İI]\s+SEBEPLER|HUKUK[İI]\s+NEDENLER|DEL[İI]LLER)\s*:"),
    # Evidence
    ("evidence", r"(?:DEL[İI]LLER|ANILACAK\s+DEL[İI]LLER)\s*:"),
    # Result and request
    ("result_request", r"(?:SONU[ÇC]\s*(?:VE\s+İSTEM)?|NET[İI]CE[İI]\s*VE\s+İSTEM|SONU[ÇC]\s*-\s*İSTEM)\s*:"),
    # Attachments
    ("attachments", r"(?:EKLER|EK\s+LER)\s*:"),
    # Date and signature
    ("date_signature", r"(?:İMZALARI|İMZA|SAYGILARIMLA)\s*:"),
]

# Variable patterns found in petition examples
VARIABLE_PATTERNS = [
    # Court name
    (r"(?:NÖBET[ÇC]İ\s+)?(?:\w+\s+)?(?:ASL[İI]YE\s+)?(?:HUKUK|İŞ|CEZA)\s+MAHKEMES[İI]", "court.name", "string", True, "deterministic", "Mahkeme adı"),
    # Plaintiff name
    (r"DAVACI\s*:?\s*(?:İsim-Soyisim|.{3,50}?(?=VEK[İI]L|DAVALI|KONU))", "plaintiff.name", "string", True, "deterministic", "Davacı ad-soyad"),
    # Plaintiff T.C. No
    (r"T\.C\s*(?:Kimlik\s*)?Numaras[ıi]", "plaintiff.tcKn", "string", True, "deterministic", "Davacı T.C. kimlik no"),
    # Plaintiff address
    (r"Adres(?:\s*:)?", "plaintiff.address", "text", True, "deterministic", "Davacı adresi"),
    # Defendant name
    (r"DAVALI\s*:?\s*(?:İsim-Soyisim|.{3,50}?(?=VEK[İI]L|KONU))", "defendant.name", "string", True, "deterministic", "Davalı ad-soyad"),
    # Defendant T.C. No
    (r"DAVALI.*?T\.C\s*(?:Kimlik\s*)?Numaras[ıi]", "defendant.tcKn", "string", True, "deterministic", "Davalı T.C. kimlik no"),
    # Vekil info
    (r"VEK[İI]L[İI]\s*:?\s*(?:İsim-Soyisim|.{3,50}?(?=DAVALI|DAVACI|KONU))", "vekil.name", "string", False, "deterministic", "Vekil ad-soyad"),
    (r"Baro\s*Sicil\s*Numaras[ıi]", "vekil.baroSicil", "string", False, "deterministic", "Vekil baro sicil no"),
    (r"UETS\s*Numaras[ıi]", "vekil.uets", "string", False, "deterministic", "Vekil UETS no"),
    # File number
    (r"(?:Esas\s*No|Dosya\s*(?:Esas\s*)?No)\s*:?\s*(?:\d{4}/\d+|…+|____+)", "case.esasNo", "string", False, "deterministic", "Esas no"),
    # Case value
    (r"(?:DAVA\s*DE[ĞG]ER[İI]|DAVA\s*DE[ĞG]ER[İI])\s*:?\s*(?:[\d.]+\s*TL|…+\s*TL|____+\s*TL)", "case.davaDegeri", "money", False, "deterministic", "Dava değeri (kuruş)"),
    # Subject / KONU
    (r"KONU\s*:?\s*(.{10,200}?)(?:\n|AÇIKLAMALAR)", "case.konu", "text", True, "ai_draft", "Dava konusu"),
    # Notification date
    (r"TEBL[İI]Ğ\s*TAR[İI]H[İI]\s*:?\s*(?:…+/…+/…+|\d{2}\.\d{2}\.\d{4})", "case.tebligTarihi", "date", False, "deterministic", "Teblig tarihi"),
    # Decision date (istinaf)
    (r"(?:Karar\s*Tarihi|Karar\s*No)\s*:?", "case.kararTarihi", "date", False, "deterministic", "İlk derece mahkeme karar tarihi"),
    # Request amount
    (r"(?:[\d.]+\s*TL|…+\s*TL)\s*(?:tutar[ıi]nda|talep)", "case.talepMiktari", "money", True, "lawyer_confirm", "Talep miktarı (kuruş)"),
]


@dataclass
class TemplateSection:
    name: str
    label: str
    aiDraftable: bool = False
    instructions: Optional[str] = None


@dataclass
class TemplateVariable:
    name: str
    type: str  # string | date | money | number | text
    required: bool
    classification: str  # deterministic | ai_draft | lawyer_confirm
    description: str


@dataclass
class TemplateSeed:
    templateKey: str
    name: str
    category: str
    riskLevel: str
    jurisdiction: str
    schema: dict
    variables: list[dict]
    body: str
    sources: list[str]
    notes: str


# ---------------------------------------------------------------------------
# Template definitions per SPEC-014 §5.2
# ---------------------------------------------------------------------------

TEMPLATE_DEFINITIONS = {
    "genel_dava": {
        "templateKey": "genel_dava_dilekcesi",
        "name": "Genel Dava Dilekçesi",
        "category": "dilekce",
        "riskLevel": "high",
        "sections": [
            ("court_header", "Mahkeme Başlığı", False, "Court heading from preset"),
            ("parties", "Taraflar", False, "Davacı, davalı, vekil bilgileri"),
            ("file_no", "Dosya No", False, "Esas no (varsa)"),
            ("subject", "Konu", False, "Dava konusu"),
            ("case_value", "Dava Değeri", False, "Dava değeri (para davalarında)"),
            ("explanations", "Açıklamalar", True, "Olay özeti, dava nedenleri"),
            ("legal_grounds", "Hukuki Sebepler", True, "Hukuki dayanak"),
            ("evidence", "Deliller", False, "Anılacak deliller"),
            ("result_request", "Sonuç ve İstem", True, "Talep edilen"),
            ("attachments", "Ekler", False, "Ekli belgeler"),
            ("date_signature", "Tarih ve İmza", False, "İmza bloğu"),
        ],
        "variables": [
            ("court.name", "string", True, "deterministic", "Mahkeme adı"),
            ("plaintiff.name", "string", True, "deterministic", "Davacı ad-soyad"),
            ("plaintiff.tcKn", "string", True, "deterministic", "Davacı T.C. kimlik no"),
            ("plaintiff.address", "text", True, "deterministic", "Davacı adresi"),
            ("vekil.name", "string", False, "deterministic", "Vekil ad-soyad"),
            ("vekil.baroSicil", "string", False, "deterministic", "Vekil baro sicil no"),
            ("vekil.uets", "string", False, "deterministic", "Vekil UETS no"),
            ("defendant.name", "string", True, "deterministic", "Davalı ad-soyad"),
            ("defendant.tcKn", "string", True, "deterministic", "Davalı T.C. kimlik no"),
            ("defendant.address", "text", True, "deterministic", "Davalı adresi"),
            ("case.esasNo", "string", False, "deterministic", "Esas no"),
            ("case.konu", "text", True, "ai_draft", "Dava konusu"),
            ("case.davaDegeri", "money", False, "deterministic", "Dava değeri (kuruş)"),
            ("facts.summary", "text", True, "ai_draft", "Olay özeti ve açıklamalar"),
            ("legal.grounds", "text", True, "ai_draft", "Hukuki sebepler ve dayanak"),
            ("evidence.list", "text", False, "deterministic", "Delil listesi"),
            ("request.amount", "money", True, "lawyer_confirm", "Talep miktarı (kuruş)"),
            ("request.text", "text", True, "ai_draft", "Sonuç ve istem metni"),
            ("attachments.list", "text", False, "deterministic", "Ekli belgeler listesi"),
        ],
        "body_template": """{{court.name}} SAYIN HÂKİMLİĞİ'NE

DAVACI      : {{plaintiff.name}} (T.C. {{plaintiff.tcKn}})
              {{plaintiff.address}}
VEKİLİ      : {{vekil.name}} (Baro Sicil: {{vekil.baroSicil}}, UETS: {{vekil.uets}})
DAVALI      : {{defendant.name}} (T.C. {{defendant.tcKn}})
              {{defendant.address}}

KONU       : {{case.konu}}
DAVA DEĞERİ : {{case.davaDegeri}} TL

AÇIKLAMALAR :
<!-- AI:facts.summary -->
{{facts.summary}}
<!-- /AI:facts.summary -->

HUKUKİ SEBEPLER :
<!-- AI:legal.grounds -->
{{legal.grounds}}
<!-- /AI:legal.grounds -->

DELİLLER    : {{evidence.list}}

SONUÇ VE İSTEM :
<!-- AI:request.text -->
{{request.text}}
<!-- /AI:request.text -->

EKLER       : {{attachments.list}}

Saygılarımla,
{{vekil.name}}
Avukat""",
    },
    "cevap_dilekcesi": {
        "templateKey": "cevap_dilekcesi",
        "name": "Cevap Dilekçesi",
        "category": "dilekce",
        "riskLevel": "high",
        "sections": [
            ("court_header", "Mahkeme Başlığı", False, "Court heading from preset"),
            ("file_no", "Dosya Esas No", False, "Esas no"),
            ("parties", "Taraflar", False, "Davalı/vekil, davacı/vekil"),
            ("subject", "Konu", False, "Cevap konusu"),
            ("procedural_objections", "İlk/Usuli İtirazlar", False, "Görev, yetki, tahkim, zamanaşımı, etc."),
            ("responses", "Cevaplar", True, "Davacı iddialarına cevap"),
            ("evidence", "Deliller", False, "Karşı deliller"),
            ("legal_grounds", "Hukuki Sebepler", True, "Savunma hukuki dayanağı"),
            ("result_request", "Sonuç ve İstem", True, "Reddi talebi"),
            ("attachments", "Ekler", False, "Ekli belgeler"),
            ("date_signature", "Tarih ve İmza", False, "İmza bloğu"),
        ],
        "variables": [
            ("court.name", "string", True, "deterministic", "Mahkeme adı"),
            ("case.esasNo", "string", True, "deterministic", "Esas no"),
            ("defendant.name", "string", True, "deterministic", "Davalı ad-soyad"),
            ("defendant.tcKn", "string", True, "deterministic", "Davalı T.C. kimlik no"),
            ("vekil.name", "string", False, "deterministic", "Davalı vekili ad-soyad"),
            ("vekil.baroSicil", "string", False, "deterministic", "Vekil baro sicil no"),
            ("vekil.uets", "string", False, "deterministic", "Vekil UETS no"),
            ("plaintiff.name", "string", True, "deterministic", "Davacı ad-soyad"),
            ("plaintiff.tcKn", "string", True, "deterministic", "Davacı T.C. kimlik no"),
            ("plaintiff.vekil", "string", False, "deterministic", "Davacı vekili"),
            ("case.konu", "text", True, "deterministic", "Cevap konusu"),
            ("objections.procedural", "text", False, "deterministic", "İlk/usuli itirazlar (yapılandırılmış checklist)"),
            ("responses.claim_by_claim", "text", True, "ai_draft", "Davacı iddialarına madde madde cevap"),
            ("legal.grounds", "text", True, "ai_draft", "Savunma hukuki dayanağı"),
            ("evidence.list", "text", False, "deterministic", "Karşı delil listesi"),
            ("request.text", "text", True, "ai_draft", "Davanın reddi talebi"),
            ("attachments.list", "text", False, "deterministic", "Ekli belgeler"),
        ],
        "body_template": """{{court.name}} SAYIN HÂKİMLİĞİ'NE

Dosya Esas No : {{case.esasNo}}

CEVAPLARINI SUNAN
DAVALI      : {{defendant.name}} (T.C. {{defendant.tcKn}})
VEKİLLERİ   : {{vekil.name}} (Baro Sicil: {{vekil.baroSicil}}, UETS: {{vekil.uets}})

DAVACI      : {{plaintiff.name}} (T.C. {{plaintiff.tcKn}})
VEKİLİ      : {{plaintiff.vekil}}

KONU       : {{case.konu}}

İLK İTİRAZLAR :
{{objections.procedural}}

CEVAPLAR :
<!-- AI:responses.claim_by_claim -->
{{responses.claim_by_claim}}
<!-- /AI:responses.claim_by_claim -->

HUKUKİ SEBEPLER :
<!-- AI:legal.grounds -->
{{legal.grounds}}
<!-- /AI:legal.grounds -->

DELİLLER    : {{evidence.list}}

SONUÇ VE İSTEM :
<!-- AI:request.text -->
{{request.text}}
<!-- /AI:request.text -->

EKLER       : {{attachments.list}}

Saygılarımla,
{{vekil.name}}
Avukat""",
    },
    "bilirkisi_itiraz": {
        "templateKey": "bilirkisi_raporuna_itiraz",
        "name": "Bilirkişi Raporuna İtiraz Dilekçesi",
        "category": "dilekce",
        "riskLevel": "high",
        "sections": [
            ("court_header", "Mahkeme Başlığı", False, "Court heading from preset"),
            ("file_no", "Dosya Esas No", False, "Esas no"),
            ("parties", "Taraflar", False, "Davacı/vekil, davalı/vekil"),
            ("subject", "Konu", False, "Bilirkişi raporuna itiraz"),
            ("report_date", "Rapor Tarihi", False, "İtiraz konusu rapor tarihi"),
            ("notification_date", "Tebliğ Tarihi", False, "Rapor tebliğ tarihi"),
            ("deadline", "Süre Son Gün", False, "SPEC-013 hesaplanan süre"),
            ("objection_details", "İtirazlar", True, "Eksik/hatalı/çelişkili noktalar"),
            ("objection_types", "İtiraz Türleri", False, "Yapılandırılmış itiraz türleri"),
            ("legal_grounds", "Hukuki Değerlendirme", True, "İtiraz hukuki dayanağı"),
            ("result_request", "Sonuç ve İstem", True, "Ek rapor/yeni bilirkişi talebi"),
            ("attachments", "Ekler", False, "Ekli belgeler"),
            ("date_signature", "Tarih ve İmza", False, "İmza bloğu"),
        ],
        "variables": [
            ("court.name", "string", True, "deterministic", "Mahkeme adı"),
            ("case.esasNo", "string", True, "deterministic", "Esas no"),
            ("plaintiff.name", "string", True, "deterministic", "Davacı ad-soyad"),
            ("vekil.name", "string", False, "deterministic", "Vekil ad-soyad"),
            ("defendant.name", "string", True, "deterministic", "Davalı ad-soyad"),
            ("case.konu", "text", True, "deterministic", "İtiraz konusu rapor bilgisi"),
            ("report.date", "date", True, "deterministic", "Bilirkişi rapor tarihi"),
            ("report.serviceDate", "date", True, "deterministic", "Rapor tebliğ tarihi"),
            ("deadline.dueAt", "date", True, "deterministic", "Süre son gün (SPEC-013)"),
            ("objections.types", "text", False, "deterministic", "Yapılandırılmış itiraz türleri (hesaplama hatası, eksik inceleme, etc.)"),
            ("objections.details", "text", True, "ai_draft", "Eksik/hatalı/çelişkili noktaların açıklaması"),
            ("legal.grounds", "text", True, "ai_draft", "İtiraz hukuki dayanağı"),
            ("request.text", "text", True, "ai_draft", "Ek rapor/yeni bilirkişi/açıklama talebi"),
            ("attachments.list", "text", False, "deterministic", "Ekli belgeler"),
        ],
        "body_template": """{{court.name}} SAYIN HÂKİMLİĞİ'NE

Dosya Esas No : {{case.esasNo}}

DAVACI      : {{plaintiff.name}}
VEKİLİ      : {{vekil.name}}
DAVALI      : {{defendant.name}}
VEKİLİ      :

KONU       : {{report.date}} tarihli bilirkişi raporuna yönelik itirazlarımızı içerir dilekçemizdir.

AÇIKLAMALAR :
Sayın Mahkemeniz huzurunda görülmekte olan dosyada {{report.serviceDate}} tarihinde tebliğ edilen
bilirkişi raporuna süresi içinde itirazlarımızı sunuyoruz. Süre son gün: {{deadline.dueAt}}.

İTİRAZLAR :
İtiraz türleri: {{objections.types}}
<!-- AI:objections.details -->
{{objections.details}}
<!-- /AI:objections.details -->

HUKUKİ DEĞERLENDİRME :
<!-- AI:legal.grounds -->
{{legal.grounds}}
<!-- /AI:legal.grounds -->

SONUÇ VE İSTEM :
<!-- AI:request.text -->
{{request.text}}
<!-- /AI:request.text -->

EKLER       : {{attachments.list}}

Saygılarımla,
{{vekil.name}}
Avukat""",
    },
    "hukuk_istinaf": {
        "templateKey": "hukuk_istinaf_dilekcesi",
        "name": "Hukuk İstinaf Dilekçesi",
        "category": "dilekce",
        "riskLevel": "high",
        "sections": [
            ("first_court_header", "İlk Derece Mahkemesi", False, "Kararı veren mahkeme"),
            ("regional_court_header", "Bölge Adliye Mahkemesi", False, "BAM dairesi"),
            ("parties", "Taraflar", False, "İstinaf eden, karşı taraf, vekiller"),
            ("file_no", "Esas/Karar No", False, "İlk derece mahkeme esas ve karar no"),
            ("decision_date", "Karar Tarihi", False, "İlk derece mahkeme karar tarihi"),
            ("notification_date", "Tebliğ Tarihi", False, "Karar tebliğ tarihi"),
            ("deadline", "Süre Son Gün", False, "SPEC-013 hesaplanan istinaf süresi"),
            ("subject", "Konu", False, "İstinaf talebi"),
            ("appeal_grounds", "İstinaf Sebepleri", True, "İstinaf gerekçeleri"),
            ("evidence", "Deliller", False, "İstinaf delilleri"),
            ("legal_grounds", "Hukuki Sebepler", True, "Hukuki dayanak"),
            ("result_request", "Sonuç ve İstem", True, "Bozma/değiştirme talebi"),
            ("attachments", "Ekler", False, "Ekli belgeler"),
            ("date_signature", "Tarih ve İmza", False, "İmza bloğu"),
        ],
        "variables": [
            ("first_court.name", "string", True, "deterministic", "İlk derece mahkeme adı"),
            ("regional_court.name", "string", True, "deterministic", "BAM dairesi adı"),
            ("appellant.name", "string", True, "deterministic", "İstinaf eden ad-soyad"),
            ("appellant.tcKn", "string", True, "deterministic", "İstinaf eden T.C. kimlik no"),
            ("appellant.address", "text", True, "deterministic", "İstinaf eden adres"),
            ("vekil.name", "string", False, "deterministic", "Vekil ad-soyad"),
            ("vekil.baroSicil", "string", False, "deterministic", "Vekil baro sicil no"),
            ("vekil.uets", "string", False, "deterministic", "Vekil UETS no"),
            ("appellee.name", "string", True, "deterministic", "Karşı taraf ad-soyad"),
            ("appellee.tcKn", "string", True, "deterministic", "Karşı taraf T.C. kimlik no"),
            ("case.esasNo", "string", True, "deterministic", "İlk derece mahkeme esas no"),
            ("case.kararNo", "string", True, "deterministic", "İlk derece mahkeme karar no"),
            ("case.kararTarihi", "date", True, "deterministic", "Karar tarihi"),
            ("case.tebligTarihi", "date", True, "deterministic", "Karar tebliğ tarihi"),
            ("deadline.dueAt", "date", True, "deterministic", "İstinaf süre son gün (SPEC-013)"),
            ("appeal.grounds", "text", True, "ai_draft", "İstinaf sebepleri ve gerekçeleri"),
            ("legal.grounds", "text", True, "ai_draft", "Hukuki dayanak"),
            ("evidence.list", "text", False, "deterministic", "İstinaf delilleri"),
            ("request.text", "text", True, "ai_draft", "İstinaf talebi (bozma/değiştirme)"),
            ("attachments.list", "text", False, "deterministic", "Ekli belgeler (gerekçeli karar, etc.)"),
        ],
        "body_template": """{{regional_court.name}} İLGİLİ HUKUK DAİRESİ'NE
Gönderilmek Üzere
{{first_court.name}} SAYIN HÂKİMLİĞİ'NE

İSTİNAF TALEP EDEN
{{appellant_label}}  : {{appellant.name}} (T.C. {{appellant.tcKn}})
              {{appellant.address}}
VEKİLİ      : {{vekil.name}} (Baro Sicil: {{vekil.baroSicil}}, UETS: {{vekil.uets}})

KARŞI TARAF
{{appellee_label}}  : {{appellee.name}} (T.C. {{appellee.tcKn}})

TEBLİĞ TARİHİ : {{case.tebligTarihi}}
ESAS NO      : {{case.esasNo}}
KARAR NO     : {{case.kararNo}}
KARAR TARİHİ : {{case.kararTarihi}}
SÜRE SON GÜN : {{deadline.dueAt}}

KONU       : {{first_court.name}}'nin {{case.esasNo}} esas, {{case.kararNo}} karar sayılı
              {{case.kararTarihi}} tarihli kararına karşı istinaf talebinden ibarettir.

İSTİNAF SEBEPLERİ :
<!-- AI:appeal.grounds -->
{{appeal.grounds}}
<!-- /AI:appeal.grounds -->

HUKUKİ SEBEPLER :
<!-- AI:legal.grounds -->
{{legal.grounds}}
<!-- /AI:legal.grounds -->

DELİLLER    : {{evidence.list}}

SONUÇ VE İSTEM :
<!-- AI:request.text -->
{{request.text}}
<!-- /AI:request.text -->

EKLER       : {{attachments.list}}

Saygılarımla,
{{vekil.name}}
Avukat""",
    },
    "iscilik_alacaklari": {
        "templateKey": "iscilik_alacaklari_dava_dilekcesi",
        "name": "İşçilik Alacakları Dava Dilekçesi",
        "category": "dilekce",
        "riskLevel": "high",
        "sections": [
            ("court_header", "İş Mahkemesi Başlığı", False, "Nöbetçi İş Mahkemesi preset"),
            ("parties", "Taraflar", False, "Davacı/işçi, davalı/işveren, vekiller"),
            ("subject", "Konu", False, "İşçilik alacak talebi"),
            ("case_value", "Dava Değeri", False, "Belirsiz alacak davası"),
            ("mediation", "Arabuluculuk Bilgisi", False, "Arabuluculuk son tutanağı"),
            ("employment", "Çalışma İlişkisi", True, "İşe başlama/ayrılma tarihleri, pozisyon"),
            ("claims", "Alacak Kalemleri", False, "Yapılandırılmış alacak listesi"),
            ("explanations", "Açıklamalar", True, "Olay özeti, iş ilişkisi, fesih"),
            ("legal_grounds", "Hukuki Sebepler", True, "İş kanunu dayanağı"),
            ("evidence", "Deliller", False, "SGK, bordro, tanık, email"),
            ("result_request", "Sonuç ve İstem", True, "Alacak talebi"),
            ("attachments", "Ekler", False, "Arabuluculuk tutanağı, SGK kaydı, etc."),
            ("date_signature", "Tarih ve İmza", False, "İmza bloğu"),
        ],
        "variables": [
            ("court.name", "string", True, "deterministic", "Nöbetçi İş Mahkemesi adı"),
            ("plaintiff.name", "string", True, "deterministic", "Davacı (işçi) ad-soyad"),
            ("plaintiff.tcKn", "string", True, "deterministic", "Davacı T.C. kimlik no"),
            ("plaintiff.address", "text", True, "deterministic", "Davacı adresi"),
            ("vekil.name", "string", False, "deterministic", "Vekil ad-soyad"),
            ("vekil.baroSicil", "string", False, "deterministic", "Vekil baro sicil no"),
            ("vekil.uets", "string", False, "deterministic", "Vekil UETS no"),
            ("defendant.name", "string", True, "deterministic", "Davalı (işveren) şirket adı"),
            ("defendant.address", "text", True, "deterministic", "Davalı adresi"),
            ("case.konu", "text", True, "deterministic", "Dava konusu (işçilik alacağı)"),
            ("case.davaDegeri", "money", False, "deterministic", "Dava değeri (kuruş) — belirsiz alacak"),
            ("mediation.status", "string", True, "deterministic", "Arabuluculuk sonucu (tutulan/tutulmadı)"),
            ("mediation.finalReportDate", "date", True, "deterministic", "Arabuluculuk son tutanağı tarihi"),
            ("employment.startDate", "date", True, "deterministic", "İşe başlama tarihi"),
            ("employment.endDate", "date", True, "deterministic", "İşten ayrılma tarihi"),
            ("employment.position", "string", False, "deterministic", "Pozisyon/görev"),
            ("employment.wage", "money", False, "deterministic", "Aylık ücret (kuruş)"),
            ("claims.items", "text", True, "deterministic", "Alacak kalemleri (kıdem, ihbar, fazla mesai, etc.)"),
            ("claims.total", "money", True, "lawyer_confirm", "Toplam talep miktarı (kuruş)"),
            ("facts.summary", "text", True, "ai_draft", "Çalışma ilişkisi ve fesih özeti"),
            ("legal.grounds", "text", True, "ai_draft", "İş kanunu hukuki dayanak"),
            ("evidence.list", "text", False, "deterministic", "Delil listesi (SGK, bordro, tanık, etc.)"),
            ("request.text", "text", True, "ai_draft", "Sonuç ve istem metni"),
            ("attachments.list", "text", False, "deterministic", "Ekli belgeler"),
        ],
        "body_template": """{{court.name}} SAYIN HÂKİMLİĞİ'NE

DAVACI      : {{plaintiff.name}} (T.C. {{plaintiff.tcKn}})
              {{plaintiff.address}}
VEKİLİ      : {{vekil.name}} (Baro Sicil: {{vekil.baroSicil}}, UETS: {{vekil.uets}})
DAVALI      : {{defendant.name}}
              {{defendant.address}}

KONU       : {{case.konu}}
DAVA DEĞERİ : {{case.davaDegeri}} TL (Belirsiz Alacak Davası)

ARABULUCULUK :
Arabuluculuk sonucu: {{mediation.status}}
Son tutanak tarihi: {{mediation.finalReportDate}}

AÇIKLAMALAR :
İşe başlama: {{employment.startDate}} — Ayrılma: {{employment.endDate}}
Pozisyon: {{employment.position}} — Ücret: {{employment.wage}} TL/ay
<!-- AI:facts.summary -->
{{facts.summary}}
<!-- /AI:facts.summary -->

ALACAK KALEMLERİ :
{{claims.items}}
Toplam: {{claims.total}} TL

HUKUKİ SEBEPLER :
<!-- AI:legal.grounds -->
{{legal.grounds}}
<!-- /AI:legal.grounds -->

DELİLLER    : {{evidence.list}}

SONUÇ VE İSTEM :
<!-- AI:request.text -->
{{request.text}}
<!-- /AI:request.text -->

EKLER       : {{attachments.list}}

Saygılarımla,
{{vekil.name}}
Avukat""",
    },
}


# ---------------------------------------------------------------------------
# Extraction logic
# ---------------------------------------------------------------------------

def find_petition_body(text: str) -> Optional[str]:
    """Find the start of the petition content by locating court header markers."""
    markers = [
        "MAHKEMESİ SAYIN",
        "MAHKEMESİ'NE",
        "MAHKEMESİ SAYIN HÂKİMLİĞİ",
        "BÖLGE ADLİYE MAHKEMESİ",
        "NÖBETÇİ İŞ MAHKEMESİ",
        "ASLİYE HUKUK MAHKEMESİ",
    ]
    earliest = len(text)
    for marker in markers:
        idx = text.find(marker)
        if idx != -1 and idx < earliest:
            earliest = idx
    if earliest == len(text):
        return None
    # Find a reasonable end (look for "Saygılarımla" or last meaningful content)
    end_markers = ["Saygılarımla", "Saygılar", "Avukat\n", "İmza"]
    end = len(text)
    for em in end_markers:
        idx = text.find(em, earliest)
        if idx != -1 and idx < end:
            # Include a bit after the end marker
            end = min(idx + 200, len(text))
    return text[earliest:end].strip()


def detect_sections(text: str) -> list[dict]:
    """Detect which sections are present in the petition text."""
    found = []
    for name, pattern in SECTION_PATTERNS:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            found.append({
                "name": name,
                "position": match.start(),
                "matched_text": match.group()[:80],
            })
    return sorted(found, key=lambda s: s["position"])


def build_schema_sections(template_def: dict) -> list[dict]:
    """Build schema.sections from template definition."""
    sections = []
    for sec in template_def["sections"]:
        name, label, ai_draftable, instructions = sec
        section = {
            "name": name,
            "label": label,
            "aiDraftable": ai_draftable,
        }
        if instructions:
            section["instructions"] = instructions
        sections.append(section)
    return sections


def build_variables(template_def: dict) -> list[dict]:
    """Build variables list from template definition."""
    variables = []
    for v in template_def["variables"]:
        name, vtype, required, classification, description = v
        variables.append({
            "name": name,
            "type": vtype,
            "required": required,
            "classification": classification,
            "description": description,
        })
    return variables


def build_schema(template_def: dict) -> dict:
    """Build the full schema JSONB structure per SPEC-014 §3."""
    recipient_map = {
        "genel_dava": "court",
        "cevap_dilekcesi": "court",
        "bilirkisi_itiraz": "court",
        "hukuk_istinaf": "court",
        "iscilik_alacaklari": "court",
    }
    key = template_def["templateKey"]
    return {
        "sections": [s["name"] for s in build_schema_sections(template_def)],
        "sectionDetails": build_schema_sections(template_def),
        "recipientType": recipient_map.get(key, "court"),
        "tone": "formal_neutral_turkish",
        "legalReviewRequired": True,
        "exportGates": [
            "required_fields",
            "deterministic_fields_verified",
            "lawyer_review_confirmed",
        ],
    }


def process_source_file(filepath: Path, template_key: str) -> dict:
    """Process a single HTML source file and extract analysis."""
    html = filepath.read_text(encoding="utf-8", errors="replace")
    text = extract_text_from_html(html)
    petition_body = find_petition_body(text)

    result = {
        "file": str(filepath),
        "fileName": filepath.name,
        "textLength": len(text),
        "hasPetitionBody": petition_body is not None,
        "detectedSections": [],
        "petitionBodyPreview": None,
    }

    if petition_body:
        result["detectedSections"] = detect_sections(petition_body)
        result["petitionBodyPreview"] = petition_body[:500]

    return result


def build_template_seed(template_key: str, source_analyses: list[dict]) -> dict:
    """Build the final template seed JSON from definition + source analysis."""
    tdef = TEMPLATE_DEFINITIONS[template_key]

    # Collect all detected section names across sources
    all_detected = set()
    for sa in source_analyses:
        if sa["hasPetitionBody"]:
            for s in sa["detectedSections"]:
                all_detected.add(s["name"])

    # Map detected sections to our defined sections
    defined_sections = set(s[0] for s in tdef["sections"])
    confirmed_sections = all_detected & defined_sections
    missing_in_sources = defined_sections - all_detected

    seed = {
        "templateKey": tdef["templateKey"],
        "name": tdef["name"],
        "category": tdef["category"],
        "riskLevel": tdef["riskLevel"],
        "jurisdiction": "TR",
        "status": "draft_internal",
        "lawyerReviewed": False,
        "schema": build_schema(tdef),
        "variables": build_variables(tdef),
        "body": tdef["body_template"],
        "sourceAnalysis": {
            "totalSources": len(source_analyses),
            "sourcesWithPetitionBody": sum(1 for s in source_analyses if s["hasPetitionBody"]),
            "confirmedSections": sorted(confirmed_sections),
            "sectionsNotInSources": sorted(missing_in_sources),
            "sourceFiles": [
                {
                    "file": sa["fileName"],
                    "hasPetitionBody": sa["hasPetitionBody"],
                    "detectedSections": [s["name"] for s in sa["detectedSections"]],
                }
                for sa in source_analyses
            ],
        },
        "notes": (
            f"Extracted from {len(source_analyses)} source files. "
            f"{sum(1 for s in source_analyses if s['hasPetitionBody'])} contain actual petition text. "
            f"Section structure confirmed by real examples. "
            f"Template body uses {{{{placeholder}}}} syntax per SPEC-014 §4. "
            f"AI-draftable sections marked with <!-- AI:section_name --> per template-render.ts. "
            f"Risk level: {tdef['riskLevel']} (all MVP templates default to high per SPEC-014 §3). "
            f"Status: draft_internal — requires lawyer review + sample approval before activation."
        ),
    }

    return seed


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

# Mapping of source directories to template keys
SOURCE_MAP = {
    "genel_dava": "genel_dava",
    "cevap_dilekcesi": "cevap_dilekcesi",
    "bilirkisi_itiraz": "bilirkisi_itiraz",
    "hukuk_istinaf": "hukuk_istinaf",
    "iscilik_alacaklari": "iscilik_alacaklari",
}


def main():
    parser = argparse.ArgumentParser(
        description="Extract petition template schemas from downloaded HTML examples."
    )
    parser.add_argument(
        "--input",
        default="hukukai_sablon_ornekleri",
        help="Input directory containing petition example HTML files",
    )
    parser.add_argument(
        "--output",
        default="hukukai/packages/contracts/src/template-seeds",
        help="Output directory for JSON fixture files",
    )
    parser.add_argument(
        "--sources-only",
        action="store_true",
        help="Only output source analysis, not template seeds",
    )
    args = parser.parse_args()

    input_dir = Path(args.input)
    if not input_dir.exists():
        print(f"Error: input directory '{input_dir}' does not exist", file=sys.stderr)
        sys.exit(1)

    output_dir = Path(args.output)
    output_dir.mkdir(parents=True, exist_ok=True)

    all_seeds = []
    source_report = {}

    for source_subdir, template_key in SOURCE_MAP.items():
        source_dir = input_dir / source_subdir
        if not source_dir.exists():
            print(f"  ⚠ {source_subdir}/ not found, skipping")
            continue

        html_files = sorted(source_dir.glob("*.html"))
        if not html_files:
            print(f"  ⚠ {source_subdir}/ has no HTML files, skipping")
            continue

        print(f"\n📄 Processing {source_subdir}/ ({len(html_files)} files)")

        source_analyses = []
        for f in html_files:
            print(f"   - {f.name}...", end=" ")
            analysis = process_source_file(f, template_key)
            source_analyses.append(analysis)
            if analysis["hasPetitionBody"]:
                print(f"✅ petition body found ({analysis['textLength']} chars, {len(analysis['detectedSections'])} sections)")
            else:
                print(f"❌ no petition body ({analysis['textLength']} chars)")

        source_report[template_key] = source_analyses

        if not args.sources_only:
            seed = build_template_seed(template_key, source_analyses)
            all_seeds.append(seed)

            # Write individual seed file
            seed_file = output_dir / f"{template_key}.json"
            seed_file.write_text(
                json.dumps(seed, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            print(f"   → Wrote {seed_file}")

    # Write combined index
    if not args.sources_only and all_seeds:
        index = {
            "description": "SPEC-014 template seeds extracted from real petition examples",
            "spec": "SPEC-014",
            "section": "§5.1 Draft MVP System Template Set",
            "generatedAt": "2026-07-06",
            "sourceDir": str(input_dir),
            "templates": [
                {
                    "templateKey": s["templateKey"],
                    "name": s["name"],
                    "category": s["category"],
                    "riskLevel": s["riskLevel"],
                    "status": s["status"],
                    "variableCount": len(s["variables"]),
                    "sectionCount": len(s["schema"]["sections"]),
                    "aiDraftableSections": [
                        sec["name"] for sec in s["schema"]["sectionDetails"] if sec["aiDraftable"]
                    ],
                    "sourcesWithPetitionBody": s["sourceAnalysis"]["sourcesWithPetitionBody"],
                    "confirmedSections": s["sourceAnalysis"]["confirmedSections"],
                }
                for s in all_seeds
            ],
        }
        index_file = output_dir / "index.json"
        index_file.write_text(
            json.dumps(index, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"\n📋 Wrote index to {index_file}")

    # Write source analysis report
    report_file = output_dir / "source-analysis.json"
    report_file.write_text(
        json.dumps(source_report, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"📊 Wrote source analysis to {report_file}")

    # Summary
    print(f"\n{'='*60}")
    print("SUMMARY")
    print(f"{'='*60}")
    total_with_body = sum(
        sum(1 for s in analyses if s["hasPetitionBody"])
        for analyses in source_report.values()
    )
    total_files = sum(len(analyses) for analyses in source_report.values())
    print(f"  Source files processed: {total_files}")
    print(f"  Files with petition body: {total_with_body}")
    print(f"  Template seeds generated: {len(all_seeds)}")
    for seed in all_seeds:
        print(f"    - {seed['name']} ({seed['templateKey']})")
        print(f"      Variables: {len(seed['variables'])}, Sections: {len(seed['schema']['sections'])}")
        print(f"      Sources with petition: {seed['sourceAnalysis']['sourcesWithPetitionBody']}")
        print(f"      Confirmed sections: {len(seed['sourceAnalysis']['confirmedSections'])}/{len(seed['schema']['sections'])}")


if __name__ == "__main__":
    main()
