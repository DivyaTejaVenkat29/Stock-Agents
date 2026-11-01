export interface StockDirectoryItem {
  symbol: string;
  name: string;
  sector: string;
  exchange: "NSE" | "BSE" | "NASDAQ" | "NYSE";
  aliases?: string[];
}

export const STOCK_DIRECTORY: StockDirectoryItem[] = [
  // --- NIFTY 50 & BLUECHIP INDIAN STOCKS ---
  { symbol: "RELIANCE.NS", name: "Reliance Industries Ltd", sector: "Energy & Conglomerate", exchange: "NSE", aliases: ["RIL", "Jio", "Reliance"] },
  { symbol: "TCS.NS", name: "Tata Consultancy Services Ltd", sector: "IT Services", exchange: "NSE", aliases: ["Tata", "TCS"] },
  { symbol: "HDFCBANK.NS", name: "HDFC Bank Ltd", sector: "Banking (Private & PSU)", exchange: "NSE", aliases: ["HDFC", "Housing Development"] },
  { symbol: "INFY.NS", name: "Infosys Ltd", sector: "IT Services", exchange: "NSE", aliases: ["Infy", "Infosys Technologies"] },
  { symbol: "ICICIBANK.NS", name: "ICICI Bank Ltd", sector: "Banking (Private & PSU)", exchange: "NSE", aliases: ["ICICI"] },
  { symbol: "SBIN.NS", name: "State Bank of India", sector: "Banking (Private & PSU)", exchange: "NSE", aliases: ["SBI", "State Bank"] },
  { symbol: "BHARTIARTL.NS", name: "Bharti Airtel Ltd", sector: "Telecommunications", exchange: "NSE", aliases: ["Airtel", "Bharti"] },
  { symbol: "ITC.NS", name: "ITC Ltd", sector: "FMCG & Conglomerate", exchange: "NSE", aliases: ["Indian Tobacco", "ITC"] },
  { symbol: "LT.NS", name: "Larsen & Toubro Ltd", sector: "Infrastructure & Engineering", exchange: "NSE", aliases: ["L&T", "Larsen"] },
  { symbol: "HINDUNILVR.NS", name: "Hindustan Unilever Ltd", sector: "FMCG & Consumer Goods", exchange: "NSE", aliases: ["HUL", "Unilever"] },
  { symbol: "KOTAKBANK.NS", name: "Kotak Mahindra Bank Ltd", sector: "Banking (Private & PSU)", exchange: "NSE", aliases: ["Kotak", "Kotak Bank"] },
  { symbol: "AXISBANK.NS", name: "Axis Bank Ltd", sector: "Banking (Private & PSU)", exchange: "NSE", aliases: ["Axis", "UTI Bank"] },
  { symbol: "BAJFINANCE.NS", name: "Bajaj Finance Ltd", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["Bajaj Finance", "Bajaj"] },
  { symbol: "BAJAJFINSV.NS", name: "Bajaj Finserv Ltd", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["Bajaj Finserv"] },
  { symbol: "CHOLAFIN.NS", name: "Cholamandalam Investment & Finance", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["Chola Finance", "Murugappa"] },
  { symbol: "SHRIRAMFIN.NS", name: "Shriram Finance Ltd", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["Shriram Finance", "STFC"] },
  { symbol: "MUTHOOTFIN.NS", name: "Muthoot Finance Ltd", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["Muthoot", "Gold Loan"] },
  { symbol: "PFC.NS", name: "Power Finance Corporation Ltd", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["PFC"] },
  { symbol: "RECLTD.NS", name: "REC Ltd", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["REC", "Rural Electrification"] },
  { symbol: "JIOFIN.NS", name: "Jio Financial Services Ltd", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["Jio Financial", "JFS"] },
  { symbol: "MARUTI.NS", name: "Maruti Suzuki India Ltd", sector: "Automobile", exchange: "NSE", aliases: ["Maruti", "Suzuki"] },
  { symbol: "TMPV.NS", name: "Tata Motors Passenger Vehicles Ltd", sector: "Automobile & EV", exchange: "NSE", aliases: ["Tata Motors PV", "TMPV", "Tata Motors", "TaMo", "Tata EV", "Nexon", "Harrier", "Safari", "Punch", "Curvv", "JLR"] },
  { symbol: "TMCV.NS", name: "Tata Motors Commercial Vehicles Ltd", sector: "Automobile & CV", exchange: "NSE", aliases: ["Tata Motors CV", "TMCV", "Tata Trucks", "Tata Buses"] },
  { symbol: "M&M.NS", name: "Mahindra & Mahindra Ltd", sector: "Automobile & Tractors", exchange: "NSE", aliases: ["Mahindra", "M&M"] },
  { symbol: "SUNPHARMA.NS", name: "Sun Pharmaceutical Industries Ltd", sector: "Pharmaceuticals", exchange: "NSE", aliases: ["Sun Pharma", "Sun"] },
  { symbol: "NTPC.NS", name: "NTPC Ltd", sector: "Power Generation", exchange: "NSE", aliases: ["National Thermal Power"] },
  { symbol: "POWERGRID.NS", name: "Power Grid Corporation of India", sector: "Power Transmission", exchange: "NSE", aliases: ["PowerGrid", "PGCIL"] },
  { symbol: "TATASTEEL.NS", name: "Tata Steel Ltd", sector: "Metals & Mining", exchange: "NSE", aliases: ["Tata Steel", "TISCO"] },
  { symbol: "JSWSTEEL.NS", name: "JSW Steel Ltd", sector: "Metals & Mining", exchange: "NSE", aliases: ["JSW Steel", "Jindal"] },
  { symbol: "HINDALCO.NS", name: "Hindalco Industries Ltd", sector: "Metals & Aluminium", exchange: "NSE", aliases: ["Hindalco", "Birla"] },
  { symbol: "COALINDIA.NS", name: "Coal India Ltd", sector: "Mining & Energy", exchange: "NSE", aliases: ["CIL", "Coal"] },
  { symbol: "ONGC.NS", name: "Oil & Natural Gas Corporation Ltd", sector: "Oil & Gas Exploration", exchange: "NSE", aliases: ["ONGC"] },
  { symbol: "TITAN.NS", name: "Titan Company Ltd (Tanishq / Fastrack)", sector: "Jewellery & Luxury Lifestyle", exchange: "NSE", aliases: ["Titan", "Tanishq", "Fastrack", "Mia", "Zoya"] },
  { symbol: "KALYANKJIL.NS", name: "Kalyan Jewellers India Ltd", sector: "Jewellery & Luxury Lifestyle", exchange: "NSE", aliases: ["Kalyan Jewellers", "Kalyan", "Candere"] },
  { symbol: "SENCO.NS", name: "Senco Gold Ltd", sector: "Jewellery & Luxury Lifestyle", exchange: "NSE", aliases: ["Senco Gold", "Senco"] },
  { symbol: "THANGAMAYL.NS", name: "Thangamayil Jewellery Ltd", sector: "Jewellery & Luxury Lifestyle", exchange: "NSE", aliases: ["Thangamayil"] },
  { symbol: "RAJESHEXPO.NS", name: "Rajesh Exports Ltd (Valcambi)", sector: "Jewellery & Luxury Lifestyle", exchange: "NSE", aliases: ["Rajesh Exports", "Valcambi"] },
  { symbol: "ADANIENT.NS", name: "Adani Enterprises Ltd", sector: "Retail, Fashion & E-Commerce", exchange: "NSE", aliases: ["Adani", "AEL"] },
  { symbol: "ADANIPORTS.NS", name: "Adani Ports & SEZ Ltd", sector: "Logistics & Ports", exchange: "NSE", aliases: ["Adani Ports", "APSEZ"] },
  { symbol: "ADANIGREEN.NS", name: "Adani Green Energy Ltd", sector: "Renewable Energy", exchange: "NSE", aliases: ["Adani Green"] },
  { symbol: "ULTRACEMCO.NS", name: "UltraTech Cement Ltd", sector: "Cement & Building Materials", exchange: "NSE", aliases: ["UltraTech", "Aditya Birla"] },
  { symbol: "AMBUJACEM.NS", name: "Ambuja Cements Ltd", sector: "Cement & Building Materials", exchange: "NSE", aliases: ["Ambuja", "Adani Cement"] },
  { symbol: "SHREECEM.NS", name: "Shree Cement Ltd", sector: "Cement & Building Materials", exchange: "NSE", aliases: ["Shree Cement"] },
  { symbol: "ACC.NS", name: "ACC Ltd", sector: "Cement & Building Materials", exchange: "NSE", aliases: ["ACC", "Associated Cement"] },
  { symbol: "DALBHARAT.NS", name: "Dalmia Bharat Ltd", sector: "Cement & Building Materials", exchange: "NSE", aliases: ["Dalmia Bharat", "Dalmia"] },
  { symbol: "JKCEMENT.NS", name: "JK Cement Ltd", sector: "Cement & Building Materials", exchange: "NSE", aliases: ["JK Cement"] },
  { symbol: "ASIANPAINT.NS", name: "Asian Paints Ltd", sector: "Paints & Home Decor", exchange: "NSE", aliases: ["Asian Paints"] },
  { symbol: "BERGEPAINT.NS", name: "Berger Paints India Ltd", sector: "Paints & Home Decor", exchange: "NSE", aliases: ["Berger Paints", "Berger"] },
  { symbol: "KANSAINER.NS", name: "Kansai Nerolac Paints Ltd", sector: "Paints & Home Decor", exchange: "NSE", aliases: ["Nerolac", "Kansai Nerolac"] },
  { symbol: "PIDILITIND.NS", name: "Pidilite Industries Ltd (Fevicol)", sector: "Paints & Home Decor", exchange: "NSE", aliases: ["Pidilite", "Fevicol", "M-Seal"] },
  { symbol: "ASTRAL.NS", name: "Astral Ltd (Pipes & Adhesives)", sector: "Paints & Home Decor", exchange: "NSE", aliases: ["Astral", "Astral Pipes"] },
  { symbol: "INDIGOPNTS.NS", name: "Indigo Paints Ltd", sector: "Paints & Home Decor", exchange: "NSE", aliases: ["Indigo Paints"] },
  { symbol: "WIPRO.NS", name: "Wipro Ltd", sector: "IT Services", exchange: "NSE", aliases: ["Wipro"] },
  { symbol: "HCLTECH.NS", name: "HCL Technologies Ltd", sector: "IT Services", exchange: "NSE", aliases: ["HCL Tech", "HCL"] },
  { symbol: "TECHM.NS", name: "Tech Mahindra Ltd", sector: "IT Services", exchange: "NSE", aliases: ["TechM", "Tech Mahindra"] },
  { symbol: "LTIM.NS", name: "LTIMindtree Ltd", sector: "IT Services", exchange: "NSE", aliases: ["LTIMindtree", "Mindtree", "LTI"] },
  { symbol: "SRIT.NS", name: "SRIT India Ltd", sector: "IT Services", exchange: "NSE", aliases: ["SRITIND", "SRITIND.NS", "SRIT", "SRIT INDIA", "SRIT INDIA LIMITED", "SRIT India"] },
  { symbol: "NESTLEIND.NS", name: "Nestle India Ltd", sector: "FMCG & Packaged Foods", exchange: "NSE", aliases: ["Nestle", "Maggi"] },
  { symbol: "BRITANNIA.NS", name: "Britannia Industries Ltd", sector: "FMCG & Bakery", exchange: "NSE", aliases: ["Britannia"] },
  { symbol: "VBL.NS", name: "Varun Beverages Ltd", sector: "FMCG & Beverages (Pepsi)", exchange: "NSE", aliases: ["Varun Beverages", "Pepsi"] },
  { symbol: "GODREJCP.NS", name: "Godrej Consumer Products Ltd", sector: "FMCG & Personal Care", exchange: "NSE", aliases: ["Godrej Consumer", "GCPL"] },
  { symbol: "DABUR.NS", name: "Dabur India Ltd", sector: "Ayurvedic & FMCG", exchange: "NSE", aliases: ["Dabur"] },
  { symbol: "MARICO.NS", name: "Marico Ltd", sector: "FMCG & Hair Care", exchange: "NSE", aliases: ["Marico", "Parachute"] },
  { symbol: "COLPAL.NS", name: "Colgate-Palmolive (India) Ltd", sector: "FMCG & Oral Care", exchange: "NSE", aliases: ["Colgate"] },
  { symbol: "TATACONSUM.NS", name: "Tata Consumer Products Ltd", sector: "FMCG & Beverages", exchange: "NSE", aliases: ["Tata Tea", "Tata Consumer"] },
  { symbol: "CIPLA.NS", name: "Cipla Ltd", sector: "Pharmaceuticals", exchange: "NSE", aliases: ["Cipla"] },
  { symbol: "DRREDDY.NS", name: "Dr. Reddy's Laboratories Ltd", sector: "Pharmaceuticals", exchange: "NSE", aliases: ["Dr Reddy", "Dr. Reddy"] },
  { symbol: "DIVISLAB.NS", name: "Divi's Laboratories Ltd", sector: "Pharma API & Specialty", exchange: "NSE", aliases: ["Divis", "Divi's Lab"] },
  { symbol: "ZYDUSLIFE.NS", name: "Zydus Lifesciences Ltd", sector: "Pharmaceuticals", exchange: "NSE", aliases: ["Zydus", "Cadila"] },
  { symbol: "APOLLOHOSP.NS", name: "Apollo Hospitals Enterprise Ltd", sector: "Healthcare & Hospitals", exchange: "NSE", aliases: ["Apollo Hospitals", "Apollo"] },
  { symbol: "MAXHEALTH.NS", name: "Max Healthcare Institute Ltd", sector: "Healthcare & Hospitals", exchange: "NSE", aliases: ["Max Healthcare", "Max Hospital"] },
  { symbol: "MANKIND.NS", name: "Mankind Pharma Ltd", sector: "Pharmaceuticals", exchange: "NSE", aliases: ["Mankind"] },
  { symbol: "LUPIN.NS", name: "Lupin Ltd", sector: "Pharmaceuticals", exchange: "NSE", aliases: ["Lupin"] },
  { symbol: "TORNTPHARM.NS", name: "Torrent Pharmaceuticals Ltd", sector: "Pharmaceuticals", exchange: "NSE", aliases: ["Torrent Pharma"] },
  { symbol: "TRENT.NS", name: "Trent Ltd (Westside / Zudio)", sector: "Retail, Fashion & E-Commerce", exchange: "NSE", aliases: ["Trent", "Zudio", "Westside", "Star Bazaar"] },
  { symbol: "DMART.NS", name: "Avenue Supermarts Ltd (DMart)", sector: "Retail, Fashion & E-Commerce", exchange: "NSE", aliases: ["DMart", "Avenue Supermarts", "Damani"] },
  { symbol: "ETERNAL.NS", name: "Eternal Ltd (ETERNAL / Blinkit)", sector: "Retail, Fashion & E-Commerce", exchange: "NSE", aliases: ["ETERNAL", "Blinkit", "Eternal", "Quick Commerce", "District", "Hyperpure"] },
  { symbol: "NYKAA.NS", name: "FSN E-Commerce Ventures (Nykaa)", sector: "Retail, Fashion & E-Commerce", exchange: "NSE", aliases: ["Nykaa", "FSN", "Beauty"] },
  { symbol: "ABFRL.NS", name: "Aditya Birla Fashion & Retail Ltd", sector: "Retail, Fashion & E-Commerce", exchange: "NSE", aliases: ["ABFRL", "Pantaloons", "Peter England", "Louis Philippe"] },
  { symbol: "VMART.NS", name: "V-Mart Retail Ltd", sector: "Retail, Fashion & E-Commerce", exchange: "NSE", aliases: ["V-Mart", "VMart"] },
  { symbol: "SHOPERSTOP.NS", name: "Shoppers Stop Ltd", sector: "Retail, Fashion & E-Commerce", exchange: "NSE", aliases: ["Shoppers Stop"] },
  { symbol: "BATAINDIA.NS", name: "Bata India Ltd", sector: "Retail, Fashion & E-Commerce", exchange: "NSE", aliases: ["Bata"] },
  { symbol: "IRCTC.NS", name: "Indian Railway Catering & Tourism Corp", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["IRCTC", "Railways", "Train Ticketing"] },
  { symbol: "RVNL.NS", name: "Rail Vikas Nigam Ltd", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["RVNL", "Rail Vikas"] },
  { symbol: "IRFC.NS", name: "Indian Railway Finance Corporation", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["IRFC", "Railway Finance"] },
  { symbol: "IRCON.NS", name: "Ircon International Ltd", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["IRCON", "Railway Construction"] },
  { symbol: "RAILTEL.NS", name: "RailTel Corporation of India Ltd", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["RailTel", "Railway Fiber", "Railwire"] },
  { symbol: "TITAGARH.NS", name: "Titagarh Rail Systems Ltd", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["Titagarh", "Railway Wagons", "Metro Coaches"] },
  { symbol: "JWL.NS", name: "Jupiter Wagons Ltd", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["Jupiter Wagons", "JWL"] },
  { symbol: "MVELECTRO.NS", name: "MV Electrosystems Ltd", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["MVELECTRO", "MV Electro", "MV Electrosystems", "Traction Electronics"] },
  { symbol: "BHEL.NS", name: "Bharat Heavy Electricals Ltd", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["BHEL", "Vande Bharat Locomotives"] },
  { symbol: "BEL.NS", name: "Bharat Electronics Ltd", sector: "Railways & Defense Infra", exchange: "NSE", aliases: ["BEL", "Defense Electronics"] },
  { symbol: "MRPL.NS", name: "Mangalore Refinery & Petrochemicals Ltd", sector: "Oil Refining & Marketing", exchange: "NSE", aliases: ["MRPL", "Mangalore Refinery", "ONGC MRPL"] },
  { symbol: "RAYMOND.NS", name: "Raymond Ltd", sector: "Textiles, Apparel & Real Estate", exchange: "NSE", aliases: ["Raymond", "Raymond Apparel"] },
  { symbol: "IOC.NS", name: "Indian Oil Corporation Ltd", sector: "Oil Refining & Marketing", exchange: "NSE", aliases: ["IOCL", "Indian Oil"] },
  { symbol: "BPCL.NS", name: "Bharat Petroleum Corporation Ltd", sector: "Oil Refining & Marketing", exchange: "NSE", aliases: ["BPCL", "Bharat Petroleum"] },
  { symbol: "HINDPETRO.NS", name: "Hindustan Petroleum Corporation Ltd", sector: "Oil Refining & Marketing", exchange: "NSE", aliases: ["HPCL", "Hindustan Petroleum"] },
  { symbol: "GAIL.NS", name: "GAIL (India) Ltd", sector: "Natural Gas Transmission", exchange: "NSE", aliases: ["GAIL"] },
  { symbol: "PETRONET.NS", name: "Petronet LNG Ltd", sector: "LNG Regasification", exchange: "NSE", aliases: ["Petronet"] },
  { symbol: "OIL.NS", name: "Oil India Ltd", sector: "Upstream Exploration", exchange: "NSE", aliases: ["Oil India"] },
  { symbol: "VEDL.NS", name: "Vedanta Ltd", sector: "Diversified Mining & Natural Resources", exchange: "NSE", aliases: ["Vedanta", "Sterlite", "Sesa"] },
  { symbol: "HINDZINC.NS", name: "Hindustan Zinc Ltd", sector: "Zinc & Silver Mining", exchange: "NSE", aliases: ["Hindustan Zinc", "HZL"] },
  { symbol: "NMDC.NS", name: "NMDC Ltd", sector: "Iron Ore Mining", exchange: "NSE", aliases: ["NMDC"] },
  { symbol: "JINDALSTEL.NS", name: "Jindal Steel & Power Ltd", sector: "Steel & Mining", exchange: "NSE", aliases: ["JSPL", "Jindal Steel"] },
  { symbol: "SAIL.NS", name: "Steel Authority of India Ltd", sector: "PSU Steel Producer", exchange: "NSE", aliases: ["SAIL"] },
  { symbol: "JSL.NS", name: "Jindal Stainless Ltd", sector: "Stainless Steel", exchange: "NSE", aliases: ["JSL", "Jindal Stainless"] },
  { symbol: "AMBUJACEM.NS", name: "Ambuja Cements Ltd", sector: "Cement & Construction Materials", exchange: "NSE", aliases: ["Ambuja", "Adani Cement"] },
  { symbol: "SHREECEM.NS", name: "Shree Cement Ltd", sector: "Cement", exchange: "NSE", aliases: ["Shree Cement"] },
  { symbol: "ACC.NS", name: "ACC Ltd", sector: "Cement", exchange: "NSE", aliases: ["ACC", "Associated Cement"] },
  { symbol: "DALBHARAT.NS", name: "Dalmia Bharat Ltd", sector: "Cement", exchange: "NSE", aliases: ["Dalmia Bharat", "Dalmia"] },
  { symbol: "JKCEMENT.NS", name: "JK Cement Ltd", sector: "Cement & White Cement", exchange: "NSE", aliases: ["JK Cement"] },
  { symbol: "GRASIM.NS", name: "Grasim Industries Ltd", sector: "Viscose & Paints (Birla Opus)", exchange: "NSE", aliases: ["Grasim", "Birla Opus"] },
  { symbol: "PERSISTENT.NS", name: "Persistent Systems Ltd", sector: "Digital Engineering & AI", exchange: "NSE", aliases: ["Persistent"] },
  { symbol: "OFSS.NS", name: "Oracle Financial Services Software Ltd", sector: "Banking Software & Fintech", exchange: "NSE", aliases: ["Oracle", "OFSS"] },
  { symbol: "MPHASIS.NS", name: "Mphasis Ltd", sector: "Cloud & Cognitive IT", exchange: "NSE", aliases: ["Mphasis"] },
  { symbol: "KPITTECH.NS", name: "KPIT Technologies Ltd", sector: "Automotive Software & EV Tech", exchange: "NSE", aliases: ["KPIT"] },
  { symbol: "COFORGE.NS", name: "Coforge Ltd", sector: "Travel & Insurance IT", exchange: "NSE", aliases: ["Coforge", "NIIT Tech"] },
  { symbol: "TATAELXSI.NS", name: "Tata Elxsi Ltd", sector: "Design & Technology Services", exchange: "NSE", aliases: ["Tata Elxsi"] },
  { symbol: "UPL.NS", name: "UPL Ltd", sector: "Agrochemicals & Crop Solutions", exchange: "NSE", aliases: ["UPL", "United Phosphorus"] },
  { symbol: "PIIND.NS", name: "PI Industries Ltd", sector: "Agrochem & Custom Synthesis (CSM)", exchange: "NSE", aliases: ["PI Industries", "PI"] },
  { symbol: "SRF.NS", name: "SRF Ltd", sector: "Specialty Chemicals & Fluorochemicals", exchange: "NSE", aliases: ["SRF"] },
  { symbol: "DEEPAKNTR.NS", name: "Deepak Nitrite Ltd", sector: "Specialty Chemicals & Phenolics", exchange: "NSE", aliases: ["Deepak Nitrite"] },
  { symbol: "TATACHEM.NS", name: "Tata Chemicals Ltd", sector: "Soda Ash & Specialty Chemicals", exchange: "NSE", aliases: ["Tata Chemicals"] },
  { symbol: "NAVINFLUOR.NS", name: "Navin Fluorine International Ltd", sector: "Fluorochemicals & CDMO", exchange: "NSE", aliases: ["Navin Fluorine"] },
  { symbol: "IDEA.NS", name: "Vodafone Idea Ltd", sector: "Telecommunications", exchange: "NSE", aliases: ["Vi", "Vodafone", "Idea"] },
  { symbol: "INDUSTOWER.NS", name: "Indus Towers Ltd", sector: "Telecom Infrastructure Towers", exchange: "NSE", aliases: ["Indus Towers", "Bharti Infratel"] },
  { symbol: "BANKBARODA.NS", name: "Bank of Baroda", sector: "PSU Banking", exchange: "NSE", aliases: ["BoB", "Bank of Baroda"] },
  { symbol: "PNB.NS", name: "Punjab National Bank", sector: "PSU Banking", exchange: "NSE", aliases: ["PNB"] },
  { symbol: "INDUSINDBK.NS", name: "IndusInd Bank Ltd", sector: "Banking & Vehicle Loans", exchange: "NSE", aliases: ["IndusInd"] },

  // --- DATA CENTERS & AI CLOUD INFRASTRUCTURE ---
  { symbol: "NETWEB.NS", name: "Netweb Technologies India Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["Netweb", "Netweb Tech", "Tyrone", "AI Servers", "Supercomputers", "Nvidia Partner"] },
  { symbol: "E2E.NS", name: "E2E Networks Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["E2E", "E2E Networks", "Cloud GPU", "H100", "A100", "TIR", "AI Cloud"] },
  { symbol: "ANANTRAJ.NS", name: "Anant Raj Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["Anant Raj", "Anantraj", "Data Center Parks", "Manesar DC", "Panchkula DC"] },
  { symbol: "SCHNEIDER.NS", name: "Schneider Electric Infrastructure", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["Schneider", "Schneider Electric", "DC Cooling", "Precision Cooling", "DC Switchgear"] },
  { symbol: "AURIONPRO.NS", name: "Aurionpro Solutions Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["Aurionpro", "Tier-4 DC", "DC Build", "Data Center EPC"] },
  { symbol: "TECHNOE.NS", name: "Techno Electric & Engineering Co", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["Techno Electric", "Techno", "Chennai DC", "Green Data Center"] },
  { symbol: "TATACOMM.NS", name: "Tata Communications Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["Tata Comm", "VSNL", "Data Centers", "Subsea Cables", "Cloud Interconnect"] },
  { symbol: "BBOX.NS", name: "Black Box Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["Black Box", "AGC Networks", "DC Cabling", "Hyperscale Interconnect"] },
  { symbol: "KAYNES.NS", name: "Kaynes Technology India Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["Kaynes", "Kaynes Tech", "Server Boards", "EMS", "AI Server EMS"] },
  { symbol: "CYIENTDLM.NS", name: "Cyient DLM Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["Cyient DLM", "Cyient", "DC Power Units", "High Density Compute"] },
  { symbol: "STLTECH.NS", name: "Sterlite Technologies Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["STL", "Sterlite Tech", "Optical Interconnect", "DC Fiber", "Ribbon Cable"] },
  { symbol: "DLINKINDIA.NS", name: "D-Link India Ltd", sector: "Data Centers & AI Cloud Infra", exchange: "NSE", aliases: ["D-Link", "DLink", "DC Switches", "Ethernet Switches"] },

  // --- BANKING & PSU (From Heatmap) ---
  { symbol: "FEDERALBNK.NS", name: "Federal Bank Ltd", sector: "Banking (Private & PSU)", exchange: "NSE", aliases: ["Federal Bank", "Fed Bank"] },
  { symbol: "CANBK.NS", name: "Canara Bank", sector: "Banking (Private & PSU)", exchange: "NSE", aliases: ["Canara Bank", "Canara"] },
  { symbol: "IDFCFIRSTB.NS", name: "IDFC First Bank Ltd", sector: "Banking (Private & PSU)", exchange: "NSE", aliases: ["IDFC First", "IDFC Bank", "Vaidyanathan"] },
  { symbol: "IOB.NS", name: "Indian Overseas Bank", sector: "Banking (Private & PSU)", exchange: "NSE", aliases: ["IOB", "Indian Overseas"] },

  // --- FINANCIAL SERVICES & NBFCS (From Heatmap) ---
  { symbol: "M&MFIN.NS", name: "Mahindra & Mahindra Financial Services", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["M&M Fin", "Mahindra Finance"] },
  { symbol: "IREDA.NS", name: "Indian Renewable Energy Dev Agency", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["IREDA", "Renewable Energy Finance"] },
  { symbol: "MANAPPURAM.NS", name: "Manappuram Finance Ltd", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["Manappuram", "Gold Loan"] },
  { symbol: "SUNDARMFIN.NS", name: "Sundaram Finance Ltd", sector: "Financial Services & NBFCs", exchange: "NSE", aliases: ["Sundaram Finance", "Sundaram"] },

  // --- POWER & RENEWABLE (From Heatmap) ---
  { symbol: "TATAPOWER.NS", name: "Tata Power Company Ltd", sector: "Power & Renewable", exchange: "NSE", aliases: ["Tata Power", "TPCL", "EV Charging"] },
  { symbol: "JSWENERGY.NS", name: "JSW Energy Ltd", sector: "Power & Renewable", exchange: "NSE", aliases: ["JSW Energy"] },
  { symbol: "NHPC.NS", name: "NHPC Ltd", sector: "Power & Renewable", exchange: "NSE", aliases: ["NHPC", "Hydro Power"] },
  { symbol: "TORNTPOWER.NS", name: "Torrent Power Ltd", sector: "Power & Renewable", exchange: "NSE", aliases: ["Torrent Power"] },
  { symbol: "SJVN.NS", name: "SJVN Ltd", sector: "Power & Renewable", exchange: "NSE", aliases: ["SJVN", "Satluj Jal Vidyut"] },
  { symbol: "NLCINDIA.NS", name: "NLC India Ltd", sector: "Power & Renewable", exchange: "NSE", aliases: ["NLC India", "Neyveli Lignite"] },
  { symbol: "CESC.NS", name: "CESC Ltd", sector: "Power & Renewable", exchange: "NSE", aliases: ["CESC", "Calcutta Electric"] },
  { symbol: "SUZLON.NS", name: "Suzlon Energy Ltd", sector: "Power & Renewable", exchange: "NSE", aliases: ["Suzlon", "Wind Energy"] },

  // --- OIL & GAS LUBRICANTS (From Heatmap) ---
  { symbol: "CASTROLIND.NS", name: "Castrol India Ltd", sector: "Oil, Gas & Energy", exchange: "NSE", aliases: ["Castrol", "Lubricants"] },

  // --- AUTOMOBILE & AUTO PARTS (From Heatmap) ---
  { symbol: "BAJAJ-AUTO.NS", name: "Bajaj Auto Ltd", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Bajaj Auto", "Pulsar", "Chetak"] },
  { symbol: "EICHERMOT.NS", name: "Eicher Motors Ltd (Royal Enfield)", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Eicher", "Royal Enfield", "Bullet"] },
  { symbol: "TVSMOTOR.NS", name: "TVS Motor Company Ltd", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["TVS", "TVS Motor", "Apache", "iQube"] },
  { symbol: "HEROMOTOCO.NS", name: "Hero MotoCorp Ltd", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Hero", "Hero Moto", "Splendor"] },
  { symbol: "MOTHERSON.NS", name: "Samvardhana Motherson International", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Motherson", "Motherson Sumi", "Wiring Harness"] },
  { symbol: "CUMMINSIND.NS", name: "Cummins India Ltd", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Cummins", "Cummins India", "Diesel Engines"] },
  { symbol: "BOSCHLTD.NS", name: "Bosch Ltd", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Bosch", "Auto Components"] },
  { symbol: "TIINDIA.NS", name: "Tube Investments of India Ltd", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["TI India", "Tube Investments", "Murugappa"] },
  { symbol: "ASHOKLEY.NS", name: "Ashok Leyland Ltd", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Ashok Leyland", "Leyland", "Trucks", "Hinduja"] },
  { symbol: "SCHAEFFLER.NS", name: "Schaeffler India Ltd", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Schaeffler", "FAG Bearings"] },
  { symbol: "BALKRISIND.NS", name: "Balkrishna Industries Ltd (BKT)", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Balkrishna", "BKT", "Off Highway Tyres"] },
  { symbol: "BHARATFORG.NS", name: "Bharat Forge Ltd", sector: "Automobile & Auto Parts", exchange: "NSE", aliases: ["Bharat Forge", "Kalyani", "Artillery", "Forging"] },

  // --- PHARMA & HEALTHCARE (From Heatmap) ---
  { symbol: "AUROPHARMA.NS", name: "Aurobindo Pharma Ltd", sector: "Pharma & Healthcare", exchange: "NSE", aliases: ["Aurobindo", "Aurobindo Pharma"] },

  // --- FMCG (From Heatmap) ---
  { symbol: "PGHH.NS", name: "Procter & Gamble Hygiene and Health Care", sector: "FMCG & Consumer Goods", exchange: "NSE", aliases: ["P&G", "PGHH", "Whisper", "Vicks"] },
  { symbol: "AWL.NS", name: "Adani Wilmar Ltd (Fortune)", sector: "FMCG & Consumer Goods", exchange: "NSE", aliases: ["Adani Wilmar", "Fortune", "Edible Oil"] },
  { symbol: "JUBLFOOD.NS", name: "Jubilant FoodWorks Ltd (Domino's)", sector: "FMCG & Consumer Goods", exchange: "NSE", aliases: ["Jubilant", "Dominos", "Pizza", "Popeyes"] },

  // --- METALS (From Heatmap) ---
  { symbol: "NATIONALUM.NS", name: "National Aluminium Company Ltd (NALCO)", sector: "Metals & Mining", exchange: "NSE", aliases: ["NALCO", "National Aluminium"] },

  // --- CEMENT & INFRA (From Heatmap) ---
  { symbol: "KAJARIACER.NS", name: "Kajaria Ceramics Ltd", sector: "Cement & Building Materials", exchange: "NSE", aliases: ["Kajaria", "Ceramic Tiles"] },
  { symbol: "RAMCOCEM.NS", name: "The Ramco Cements Ltd", sector: "Cement & Building Materials", exchange: "NSE", aliases: ["Ramco Cement", "Ramco"] },

  // --- PAINTS & HOME DECOR (From Heatmap) ---
  { symbol: "SUPREMEIND.NS", name: "Supreme Industries Ltd", sector: "Paints & Home Decor", exchange: "NSE", aliases: ["Supreme Industries", "Plastic Pipes"] },
  { symbol: "CENTURYPLY.NS", name: "Century Plyboards (India) Ltd", sector: "Paints & Home Decor", exchange: "NSE", aliases: ["Century Ply", "Century Plyboards"] },

  // --- TELECOM & NETWORKING (From Heatmap) ---
  { symbol: "ITI.NS", name: "ITI Ltd", sector: "Telecom & Networking", exchange: "NSE", aliases: ["ITI", "Indian Telephone Industries"] },
  { symbol: "TEJASNET.NS", name: "Tejas Networks Ltd (Tata)", sector: "Telecom & Networking", exchange: "NSE", aliases: ["Tejas", "Tejas Networks", "Optical Networking"] },
  { symbol: "TTML.NS", name: "Tata Teleservices (Maharashtra) Ltd", sector: "Telecom & Networking", exchange: "NSE", aliases: ["TTML", "Tata Teleservices"] },
  { symbol: "HFCL.NS", name: "HFCL Ltd (Himachal Futuristic)", sector: "Telecom & Networking", exchange: "NSE", aliases: ["HFCL", "Optical Fiber Cable"] },

  // --- CONSUMER DURABLES & ELECTRONICS (From Heatmap) ---
  { symbol: "DIXON.NS", name: "Dixon Technologies (India) Ltd", sector: "Consumer Durables & Electronics", exchange: "NSE", aliases: ["Dixon", "Dixon Tech", "Mobile EMS", "Electronics"] },
  { symbol: "AMBER.NS", name: "Amber Enterprises India Ltd", sector: "Consumer Durables & Electronics", exchange: "NSE", aliases: ["Amber", "Amber Enterprises", "AC Components", "HVAC"] },
  { symbol: "VOLTAS.NS", name: "Voltas Ltd (Tata)", sector: "Consumer Durables & Electronics", exchange: "NSE", aliases: ["Voltas", "Tata AC", "Air Conditioners"] },
  { symbol: "HAVELLS.NS", name: "Havells India Ltd", sector: "Consumer Durables & Electronics", exchange: "NSE", aliases: ["Havells", "Lloyd", "Crabtree", "Switchgear"] },
  { symbol: "POLYCAB.NS", name: "Polycab India Ltd", sector: "Consumer Durables & Electronics", exchange: "NSE", aliases: ["Polycab", "Cables", "Wires"] },
  { symbol: "CROMPTON.NS", name: "Crompton Greaves Consumer Electricals", sector: "Consumer Durables & Electronics", exchange: "NSE", aliases: ["Crompton", "Crompton Greaves", "Fans"] },
  { symbol: "BLUESTARCO.NS", name: "Blue Star Ltd", sector: "Consumer Durables & Electronics", exchange: "NSE", aliases: ["Blue Star", "Commercial Refrigeration", "AC"] },

  // --- HOTELS & HOSPITALITY (From Heatmap) ---
  { symbol: "INDHOTEL.NS", name: "The Indian Hotels Company Ltd (Taj)", sector: "Hotels & Hospitality", exchange: "NSE", aliases: ["Taj Hotels", "IHCL", "Indian Hotels", "Ginger", "Vivanta"] },
  { symbol: "LEMONTREE.NS", name: "Lemon Tree Hotels Ltd", sector: "Hotels & Hospitality", exchange: "NSE", aliases: ["Lemon Tree", "Lemon Tree Hotels"] },
  { symbol: "EIHAHOTELS.NS", name: "EIH Associated Hotels Ltd (Oberoi)", sector: "Hotels & Hospitality", exchange: "NSE", aliases: ["Oberoi", "EIH", "Trident"] },
  { symbol: "CHALET.NS", name: "Chalet Hotels Ltd", sector: "Hotels & Hospitality", exchange: "NSE", aliases: ["Chalet", "Chalet Hotels", "Marriott Partner"] },

  // --- SPECIALTY CHEMICALS (From Heatmap) ---
  { symbol: "AARTIIND.NS", name: "Aarti Industries Ltd", sector: "Chemicals & Specialty Materials", exchange: "NSE", aliases: ["Aarti", "Aarti Industries", "Benzene Chemistry"] },

  // --- MAJOR US / GLOBAL TECH LEADERS ---
  { symbol: "AAPL", name: "Apple Inc.", sector: "Consumer Technology", exchange: "NASDAQ", aliases: ["Apple", "iPhone", "Mac"] },
  { symbol: "NVDA", name: "NVIDIA Corporation", sector: "AI Hardware & Semiconductors", exchange: "NASDAQ", aliases: ["Nvidia", "GPU", "AI"] },
  { symbol: "MSFT", name: "Microsoft Corporation", sector: "Cloud Software & AI", exchange: "NASDAQ", aliases: ["Microsoft", "Azure", "Windows"] },
  { symbol: "GOOGL", name: "Alphabet Inc. (Google)", sector: "Search, Cloud & AI", exchange: "NASDAQ", aliases: ["Google", "Alphabet", "YouTube"] },
  { symbol: "AMZN", name: "Amazon.com Inc.", sector: "E-Commerce & AWS Cloud", exchange: "NASDAQ", aliases: ["Amazon", "AWS"] },
  { symbol: "META", name: "Meta Platforms Inc.", sector: "Social Media & VR", exchange: "NASDAQ", aliases: ["Meta", "Facebook", "Instagram"] },
  { symbol: "TSLA", name: "Tesla Inc.", sector: "Electric Vehicles & Energy Storage", exchange: "NASDAQ", aliases: ["Tesla", "Elon Musk"] },
  { symbol: "JPM", name: "JPMorgan Chase & Co.", sector: "Investment Banking & Wealth", exchange: "NYSE", aliases: ["JPMorgan", "Chase", "Morgan"] },
  { symbol: "XOM", name: "Exxon Mobil Corporation", sector: "Integrated Oil & Gas", exchange: "NYSE", aliases: ["Exxon", "Mobil"] },
  { symbol: "JNJ", name: "Johnson & Johnson", sector: "Pharmaceuticals & MedTech", exchange: "NYSE", aliases: ["J&J", "Johnson"] },
];

/**
 * Intelligent search matcher: checks company full name, aliases, symbol, and sector.
 * Ranks company name exact/prefix matches highest.
 */
export function searchStockDirectory(query: string, limit = 8): StockDirectoryItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const exactName: StockDirectoryItem[] = [];
  const startsWithName: StockDirectoryItem[] = [];
  const containsName: StockDirectoryItem[] = [];
  const aliasMatch: StockDirectoryItem[] = [];
  const symbolMatch: StockDirectoryItem[] = [];

  for (const item of STOCK_DIRECTORY) {
    const nameLower = item.name.toLowerCase();
    const symLower = item.symbol.toLowerCase();
    const cleanSym = symLower.replace(".ns", "").replace(".bo", "");

    if (nameLower === q) {
      exactName.push(item);
    } else if (nameLower.startsWith(q)) {
      startsWithName.push(item);
    } else if (nameLower.includes(q)) {
      containsName.push(item);
    } else if (item.aliases?.some((a) => a.toLowerCase().includes(q))) {
      aliasMatch.push(item);
    } else if (symLower.startsWith(q) || cleanSym.startsWith(q) || symLower.includes(q)) {
      symbolMatch.push(item);
    }
  }

  const combined = [
    ...exactName,
    ...startsWithName,
    ...containsName,
    ...aliasMatch,
    ...symbolMatch,
  ];

  // Remove duplicates while preserving prioritized ranking
  const seen = new Set<string>();
  const results: StockDirectoryItem[] = [];
  for (const item of combined) {
    if (!seen.has(item.symbol)) {
      seen.add(item.symbol);
      results.push(item);
      if (results.length >= limit) break;
    }
  }

  return results;
}

export const SYMBOL_ALIAS_MAP: Record<string, string> = {
  "SRITIND.NS": "SRIT.NS",
  "SRITIND": "SRIT.NS",
  "SRITINDIA.NS": "SRIT.NS",
  "SRITINDIA": "SRIT.NS",
  "SRIT": "SRIT.NS",
};

export function resolveStockSymbol(symbol: string): string {
  if (!symbol) return symbol;
  const upper = symbol.trim().toUpperCase();
  if (SYMBOL_ALIAS_MAP[upper]) return SYMBOL_ALIAS_MAP[upper];
  if (upper.endsWith(".NS")) {
    const bare = upper.slice(0, -3);
    if (SYMBOL_ALIAS_MAP[bare]) return SYMBOL_ALIAS_MAP[bare];
  }
  return upper;
}
