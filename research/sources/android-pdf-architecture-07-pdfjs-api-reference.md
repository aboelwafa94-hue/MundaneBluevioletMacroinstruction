Source: https://github.com/mozilla/pdf.js/blob/master/src/display/api.js
Title: pdf.js/src/display/api.js at master · mozilla/pdf.js · GitHub
Fetched: 2026-12-08T15:58:48.479Z

[Skip to content](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js#start-of-content)

You signed in with another tab or window. [Reload](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js) to refresh your session.You signed out in another tab or window. [Reload](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js) to refresh your session.You switched accounts on another tab or window. [Reload](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js) to refresh your session.Dismiss alert

{{ message }}

## Collapse file tree

## Files

master

Search this repository(forward slash)` forward slash/`

/

# api.js

Copy path

Blame

More file actions

Blame

More file actions

## Latest commit

[![calixteman](https://avatars.githubusercontent.com/u/5641725?v=4&size=40)](https://github.com/calixteman)[calixteman](https://github.com/mozilla/pdf.js/commits?author=calixteman)

[Fix JSDoc for the extractPages printToPDF option](https://github.com/mozilla/pdf.js/commit/1e289ff1158732a2ddaaef4a48b9e38ec3d772d8)

failure

3 days agoDec 5, 2026

[1e289ff](https://github.com/mozilla/pdf.js/commit/1e289ff1158732a2ddaaef4a48b9e38ec3d772d8) · 3 days agoDec 5, 2026

## History

[History](https://github.com/mozilla/pdf.js/commits/master/src/display/api.js)

Open commit details

[View commit history for this file.](https://github.com/mozilla/pdf.js/commits/master/src/display/api.js) History

3679 lines (3304 loc) · 116 KB

/

# api.js

Copy path

Top

## File metadata and controls

- Code

- Blame


3679 lines (3304 loc) · 116 KB

[Raw](https://github.com/mozilla/pdf.js/raw/refs/heads/master/src/display/api.js)

Copy raw file

Download raw file

You must be signed in to make or propose changes

More edit options

Open symbols panel

Edit and raw actions

1

2

3

4

5

6

7

8

9

10

11

12

13

14

15

16

17

18

19

20

21

22

23

24

25

26

27

28

29

30

31

32

33

34

35

36

37

38

39

40

41

42

43

44

45

46

47

48

49

50

51

52

53

54

55

56

57

58

59

60

61

62

63

64

65

66

67

68

69

70

71

72

73

74

75

76

77

78

79

80

81

82

83

84

85

86

87

88

89

90

91

92

93

94

95

96

97

98

99

100

101

102

103

104

105

106

107

108

109

110

111

112

113

114

115

116

117

118

119

120

121

122

123

124

125

126

127

128

129

130

131

132

133

134

135

136

137

138

139

140

141

142

143

144

145

146

147

148

149

150

151

152

153

154

155

156

157

158

159

160

161

162

163

164

165

166

167

168

169

170

171

172

173

174

175

176

177

178

179

180

181

182

183

184

185

186

187

188

189

190

191

192

193

194

195

196

197

198

199

200

201

202

203

204

205

206

207

208

209

210

211

212

213

214

215

216

217

218

219

220

221

222

223

224

225

226

227

228

229

230

231

232

233

234

235

236

237

238

239

240

241

242

243

244

245

246

247

248

249

250

251

252

253

254

255

256

257

258

259

260

261

262

263

264

265

266

267

268

269

270

271

272

273

274

275

276

277

278

279

280

281

282

283

284

285

286

287

288

289

290

291

292

293

294

295

296

297

298

299

300

301

302

303

304

305

306

307

308

309

310

311

312

313

314

315

316

317

318

319

320

321

322

323

324

325

326

327

328

329

330

331

332

333

334

335

336

337

338

339

340

341

342

343

344

345

346

347

348

349

350

351

352

353

354

355

356

357

358

359

360

361

362

363

364

365

366

367

368

369

370

371

372

373

374

375

376

377

378

379

380

381

382

383

384

385

386

387

388

389

390

391

392

393

394

395

396

397

398

399

400

401

402

403

404

405

406

407

408

409

410

411

412

413

414

415

416

417

418

419

420

421

422

423

424

425

426

427

428

429

430

431

432

433

434

435

436

437

438

439

440

441

442

443

444

445

446

447

448

449

450

451

452

453

454

455

456

457

458

459

460

461

462

463

464

465

466

467

468

469

470

471

472

473

474

475

476

477

478

479

480

481

482

483

484

485

486

487

488

489

490

491

492

493

494

495

496

497

498

499

500

501

502

503

504

505

506

507

508

509

510

511

512

513

514

515

516

517

518

519

520

521

522

523

524

525

526

527

528

529

530

531

532

533

534

535

536

537

538

539

540

541

542

543

544

545

546

547

548

549

550

551

552

553

554

555

556

557

558

559

560

561

562

563

564

565

566

567

568

569

570

571

572

573

574

575

576

577

578

579

580

581

582

583

584

585

586

587

588

589

590

591

592

593

594

595

596

597

598

599

600

601

602

603

604

605

606

607

608

609

610

611

612

613

614

615

616

617

618

619

620

621

622

623

624

625

626

627

628

629

630

631

632

633

634

635

636

637

638

639

640

641

642

643

644

645

646

647

648

649

650

651

652

653

654

655

656

657

658

659

660

661

662

663

664

665

666

667

668

669

670

671

672

673

674

675

676

677

678

679

680

681

682

683

684

685

686

687

688

689

690

691

692

693

694

695

696

697

698

699

700

701

702

703

704

705

706

707

708

709

710

711

712

713

714

715

716

717

718

719

720

721

722

723

724

725

726

727

728

729

730

731

732

733

734

735

736

737

738

739

740

741

742

743

744

745

746

747

748

749

750

751

752

753

754

755

756

757

758

759

760

761

762

763

764

765

766

767

768

769

770

771

772

773

774

775

776

777

778

779

780

781

782

783

784

785

786

787

788

789

790

791

792

793

794

795

796

797

798

799

800

801

802

803

804

805

806

807

808

809

810

811

812

813

814

815

816

817

818

819

820

821

822

823

824

825

826

827

828

829

830

831

832

833

834

835

836

837

838

839

840

841

842

843

844

845

846

847

848

849

850

851

852

853

854

855

856

857

858

859

860

861

862

863

864

865

866

867

868

869

870

871

872

873

874

875

876

877

878

879

880

881

882

883

884

885

886

887

888

889

890

891

892

893

894

895

896

897

898

899

900

901

902

903

904

905

906

907

908

909

910

911

912

913

914

915

916

917

918

919

920

921

922

923

924

925

926

927

928

929

930

931

932

933

934

935

936

937

938

939

940

941

942

943

944

945

946

947

948

949

950

951

952

953

954

955

956

957

958

959

960

961

962

963

964

965

966

967

968

969

970

971

972

973

974

975

976

977

978

979

980

981

982

983

984

985

986

987

988

989

990

991

992

993

994

995

996

997

998

999

1000

1001

1002

1003

1004

1005

1006

1007

1008

1009

1010

1011

1012

1013

1014

1015

1016

1017

1018

1019

1020

1021

1022

1023

1024

1025

1026

1027

1028

1029

1030

1031

1032

1033

1034

1035

1036

1037

1038

1039

1040

1041

1042

1043

1044

1045

1046

1047

1048

1049

1050

1051

1052

1053

1054

1055

1056

1057

1058

1059

1060

1061

1062

1063

1064

1065

1066

1067

1068

1069

1070

1071

1072

1073

1074

1075

1076

1077

1078

1079

1080

1081

1082

1083

1084

1085

1086

1087

1088

1089

1090

1091

1092

1093

1094

1095

1096

1097

1098

1099

1100

1101

1102

1103

1104

1105

1106

1107

1108

1109

1110

1111

1112

1113

1114

1115

1116

1117

1118

1119

1120

1121

1122

1123

1124

1125

1126

1127

1128

1129

1130

1131

1132

1133

1134

1135

1136

1137

1138

1139

1140

1141

1142

1143

1144

1145

1146

1147

1148

1149

1150

1151

1152

1153

1154

1155

1156

1157

1158

1159

1160

1161

1162

1163

1164

1165

1166

1167

1168

1169

1170

1171

1172

1173

1174

1175

1176

1177

1178

1179

1180

1181

1182

1183

1184

1185

1186

1187

1188

1189

1190

1191

1192

1193

1194

1195

1196

1197

1198

1199

1200

1201

1202

1203

1204

1205

1206

1207

1208

1209

1210

1211

1212

1213

1214

1215

1216

1217

1218

1219

1220

1221

1222

1223

1224

1225

1226

1227

1228

1229

1230

1231

1232

1233

1234

1235

1236

1237

1238

1239

1240

1241

1242

1243

1244

1245

1246

1247

1248

1249

1250

1251

1252

1253

1254

1255

1256

1257

1258

1259

1260

1261

1262

1263

1264

1265

1266

1267

1268

1269

1270

1271

1272

1273

1274

1275

1276

1277

1278

1279

1280

1281

1282

1283

1284

1285

1286

1287

1288

1289

1290

1291

1292

1293

1294

1295

1296

1297

1298

1299

1300

1301

1302

1303

1304

1305

1306

1307

1308

1309

1310

1311

1312

1313

1314

1315

1316

1317

1318

1319

1320

1321

1322

1323

1324

1325

1326

1327

1328

1329

1330

1331

1332

1333

1334

1335

1336

1337

1338

1339

1340

1341

1342

1343

1344

1345

1346

1347

1348

1349

1350

1351

1352

1353

1354

1355

1356

1357

1358

1359

1360

1361

1362

1363

1364

1365

1366

1367

1368

1369

1370

1371

1372

1373

1374

1375

1376

1377

1378

1379

1380

1381

1382

1383

1384

1385

1386

1387

1388

1389

1390

1391

1392

1393

1394

1395

1396

1397

1398

1399

1400

1401

1402

1403

1404

1405

1406

1407

1408

1409

1410

1411

1412

1413

1414

1415

1416

1417

1418

1419

1420

1421

1422

1423

1424

1425

1426

1427

1428

1429

1430

1431

1432

1433

1434

1435

1436

1437

1438

1439

1440

1441

1442

1443

1444

1445

1446

1447

1448

1449

1450

1451

1452

1453

1454

1455

1456

1457

1458

1459

1460

1461

1462

1463

1464

1465

1466

1467

1468

1469

1470

1471

1472

1473

1474

1475

1476

1477

1478

1479

1480

1481

1482

1483

1484

1485

1486

1487

1488

1489

1490

1491

1492

1493

1494

1495

1496

1497

1498

1499

1500

1501

1502

1503

1504

1505

1506

1507

1508

1509

1510

1511

1512

1513

1514

1515

1516

1517

1518

1519

1520

1521

1522

1523

1524

1525

1526

1527

1528

1529

1530

1531

1532

1533

1534

1535

1536

1537

1538

1539

1540

1541

1542

1543

1544

1545

1546

1547

1548

1549

1550

1551

1552

1553

1554

1555

1556

1557

1558

1559

1560

1561

1562

1563

1564

1565

1566

1567

1568

1569

1570

1571

1572

1573

1574

1575

1576

1577

1578

1579

1580

1581

1582

1583

1584

1585

1586

1587

1588

1589

1590

1591

1592

1593

1594

1595

1596

1597

1598

1599

1600

1601

1602

1603

1604

1605

1606

1607

1608

1609

1610

1611

1612

1613

1614

1615

1616

1617

1618

1619

1620

1621

1622

1623

1624

1625

1626

1627

1628

1629

1630

1631

1632

1633

1634

1635

1636

1637

1638

1639

1640

1641

1642

1643

1644

1645

1646

1647

1648

1649

1650

1651

1652

1653

1654

1655

1656

1657

1658

1659

1660

1661

1662

1663

1664

1665

1666

1667

1668

1669

1670

1671

1672

1673

1674

1675

1676

1677

1678

1679

1680

1681

1682

1683

1684

1685

1686

1687

1688

1689

1690

1691

1692

1693

1694

1695

1696

1697

1698

1699

1700

1701

1702

1703

1704

1705

1706

1707

1708

1709

1710

1711

1712

1713

1714

1715

1716

1717

1718

1719

1720

1721

1722

1723

1724

1725

1726

1727

1728

1729

1730

1731

1732

1733

1734

1735

1736

1737

1738

1739

1740

1741

1742

1743

1744

1745

1746

1747

1748

1749

1750

1751

1752

1753

1754

1755

1756

1757

1758

1759

1760

1761

1762

1763

1764

1765

1766

1767

1768

1769

1770

1771

1772

1773

1774

1775

1776

1777

1778

1779

1780

1781

1782

1783

1784

1785

1786

1787

1788

1789

1790

1791

1792

1793

1794

1795

1796

1797

1798

1799

1800

1801

1802

1803

1804

1805

1806

1807

1808

1809

1810

1811

1812

1813

1814

1815

1816

1817

1818

1819

1820

1821

1822

1823

1824

1825

1826

1827

1828

1829

1830

1831

1832

1833

1834

1835

1836

1837

1838

1839

1840

1841

1842

1843

1844

1845

1846

1847

1848

1849

1850

1851

1852

1853

1854

1855

1856

1857

1858

1859

1860

1861

1862

1863

1864

1865

1866

1867

1868

1869

1870

1871

1872

1873

1874

1875

1876

1877

1878

1879

1880

1881

1882

1883

1884

1885

1886

1887

1888

1889

1890

1891

1892

1893

1894

1895

1896

1897

1898

1899

1900

1901

1902

1903

1904

1905

1906

1907

1908

1909

1910

1911

1912

1913

1914

1915

1916

1917

1918

1919

1920

1921

1922

1923

1924

1925

1926

1927

1928

1929

1930

1931

1932

1933

1934

1935

1936

1937

1938

1939

1940

1941

1942

1943

1944

1945

1946

1947

1948

1949

1950

1951

1952

1953

1954

1955

1956

1957

1958

1959

1960

1961

1962

1963

1964

1965

1966

1967

1968

1969

1970

1971

1972

1973

1974

1975

1976

1977

1978

1979

1980

1981

1982

1983

1984

1985

1986

1987

1988

1989

1990

1991

1992

1993

1994

1995

1996

1997

1998

1999

2000

2001

2002

2003

2004

2005

2006

2007

2008

2009

2010

2011

2012

2013

2014

2015

2016

2017

2018

2019

2020

2021

2022

2023

2024

2025

2026

2027

2028

2029

2030

2031

2032

2033

2034

2035

2036

2037

2038

2039

2040

2041

2042

2043

2044

2045

2046

2047

2048

2049

2050

2051

2052

2053

2054

2055

2056

2057

2058

2059

2060

2061

2062

2063

2064

2065

2066

2067

2068

2069

2070

2071

2072

2073

2074

2075

2076

2077

2078

2079

2080

2081

2082

2083

2084

2085

2086

2087

2088

2089

2090

2091

2092

2093

2094

2095

2096

2097

2098

2099

2100

2101

2102

2103

2104

2105

2106

2107

2108

2109

2110

2111

2112

2113

2114

2115

2116

2117

2118

2119

2120

2121

2122

2123

2124

2125

2126

2127

2128

2129

2130

2131

2132

2133

2134

2135

2136

2137

2138

2139

2140

2141

2142

2143

2144

2145

2146

2147

2148

2149

2150

2151

2152

2153

2154

2155

2156

2157

2158

2159

2160

2161

2162

2163

2164

2165

2166

2167

2168

2169

2170

2171

2172

2173

2174

2175

2176

2177

2178

2179

2180

2181

2182

2183

2184

2185

2186

2187

2188

2189

2190

2191

2192

2193

2194

2195

2196

2197

2198

2199

2200

2201

2202

2203

2204

2205

2206

2207

2208

2209

2210

2211

2212

2213

2214

2215

2216

2217

2218

2219

2220

2221

2222

2223

2224

2225

2226

2227

2228

2229

2230

2231

2232

2233

2234

2235

2236

2237

2238

2239

2240

2241

2242

2243

2244

2245

2246

2247

2248

2249

2250

2251

2252

2253

2254

2255

2256

2257

2258

2259

2260

2261

2262

2263

2264

2265

2266

2267

2268

2269

2270

2271

2272

2273

2274

2275

2276

2277

2278

2279

2280

2281

2282

2283

2284

2285

2286

2287

2288

2289

2290

2291

2292

2293

2294

2295

2296

2297

2298

2299

2300

2301

2302

2303

2304

2305

2306

2307

2308

2309

2310

2311

2312

2313

2314

2315

2316

2317

2318

2319

2320

2321

2322

2323

2324

2325

2326

2327

2328

2329

2330

2331

2332

2333

2334

2335

2336

2337

2338

2339

2340

2341

2342

2343

2344

2345

2346

2347

2348

2349

2350

2351

2352

2353

2354

2355

2356

2357

2358

2359

2360

2361

2362

2363

2364

2365

2366

2367

2368

2369

2370

2371

2372

2373

2374

2375

2376

2377

2378

2379

2380

2381

2382

2383

2384

2385

2386

2387

2388

2389

2390

2391

2392

2393

2394

2395

2396

2397

2398

2399

2400

2401

2402

2403

2404

2405

2406

2407

2408

2409

2410

2411

2412

2413

2414

2415

2416

2417

2418

2419

2420

2421

2422

2423

2424

2425

2426

2427

2428

2429

2430

2431

2432

2433

2434

2435

2436

2437

2438

2439

2440

2441

2442

2443

2444

2445

2446

2447

2448

2449

2450

2451

2452

2453

2454

2455

2456

2457

2458

2459

2460

2461

2462

2463

2464

2465

2466

2467

2468

2469

2470

2471

2472

2473

2474

2475

2476

2477

2478

2479

2480

2481

2482

2483

2484

2485

2486

2487

2488

2489

2490

2491

2492

2493

2494

2495

2496

2497

2498

2499

2500

2501

2502

2503

2504

2505

2506

2507

2508

2509

2510

2511

2512

2513

2514

2515

2516

2517

2518

2519

2520

2521

2522

2523

2524

2525

2526

2527

2528

2529

2530

2531

2532

2533

2534

2535

2536

2537

2538

2539

2540

2541

2542

2543

2544

2545

2546

2547

2548

2549

2550

2551

2552

2553

2554

2555

2556

2557

2558

2559

2560

2561

2562

2563

2564

2565

2566

2567

2568

2569

2570

2571

2572

2573

2574

2575

2576

2577

2578

2579

2580

2581

2582

2583

2584

2585

2586

2587

2588

2589

2590

2591

2592

2593

2594

2595

2596

2597

2598

2599

2600

2601

2602

2603

2604

2605

2606

2607

2608

2609

2610

2611

2612

2613

2614

2615

2616

2617

2618

2619

2620

2621

2622

2623

2624

2625

2626

2627

2628

2629

2630

2631

2632

2633

2634

2635

2636

2637

2638

2639

2640

2641

2642

2643

2644

2645

2646

2647

2648

2649

2650

2651

2652

2653

2654

2655

2656

2657

2658

2659

2660

2661

2662

2663

2664

2665

2666

2667

2668

2669

2670

2671

2672

2673

2674

2675

2676

2677

2678

2679

2680

2681

2682

2683

2684

2685

2686

2687

2688

2689

2690

2691

2692

2693

2694

2695

2696

2697

2698

2699

2700

2701

2702

2703

2704

2705

2706

2707

2708

2709

2710

2711

2712

2713

2714

2715

2716

2717

2718

2719

2720

2721

2722

2723

2724

2725

2726

2727

2728

2729

2730

2731

2732

2733

2734

2735

2736

2737

2738

2739

2740

2741

2742

2743

2744

2745

2746

2747

2748

2749

2750

2751

2752

2753

2754

2755

2756

2757

2758

2759

2760

2761

2762

2763

2764

2765

2766

2767

2768

2769

2770

2771

2772

2773

2774

2775

2776

2777

2778

2779

2780

2781

2782

2783

2784

2785

2786

2787

2788

2789

2790

2791

2792

2793

2794

2795

2796

2797

2798

2799

2800

2801

2802

2803

2804

2805

2806

2807

2808

2809

2810

2811

2812

2813

2814

2815

2816

2817

2818

2819

2820

2821

2822

2823

2824

2825

2826

2827

2828

2829

2830

2831

2832

2833

2834

2835

2836

2837

2838

2839

2840

2841

2842

2843

2844

2845

2846

2847

2848

2849

2850

2851

2852

2853

2854

2855

2856

2857

2858

2859

2860

2861

2862

2863

2864

2865

2866

2867

2868

2869

2870

2871

2872

2873

2874

2875

2876

2877

2878

2879

2880

2881

2882

2883

2884

2885

2886

2887

2888

2889

2890

2891

2892

2893

2894

2895

2896

2897

2898

2899

2900

2901

2902

2903

2904

2905

2906

2907

2908

2909

2910

2911

2912

2913

2914

2915

2916

2917

2918

2919

2920

2921

2922

2923

2924

2925

2926

2927

2928

2929

2930

2931

2932

2933

2934

2935

2936

2937

2938

2939

2940

2941

2942

2943

2944

2945

2946

2947

2948

2949

2950

2951

2952

2953

2954

2955

2956

2957

2958

2959

2960

2961

2962

2963

2964

2965

2966

2967

2968

2969

2970

2971

2972

2973

2974

2975

2976

2977

2978

2979

2980

2981

2982

2983

2984

2985

2986

2987

2988

2989

2990

2991

2992

2993

2994

2995

2996

2997

2998

2999

3000

3001

3002

3003

3004

3005

3006

3007

3008

3009

3010

3011

3012

3013

3014

3015

3016

3017

3018

3019

3020

3021

3022

3023

3024

3025

3026

3027

3028

3029

3030

3031

3032

3033

3034

3035

3036

3037

3038

3039

3040

3041

3042

3043

3044

3045

3046

3047

3048

3049

3050

3051

3052

3053

3054

3055

3056

3057

3058

3059

3060

3061

3062

3063

3064

3065

3066

3067

3068

3069

3070

3071

3072

3073

3074

3075

3076

3077

3078

3079

3080

3081

3082

3083

3084

3085

3086

3087

3088

3089

3090

3091

3092

3093

3094

3095

3096

3097

3098

3099

3100

3101

3102

3103

3104

3105

3106

3107

3108

3109

3110

3111

3112

3113

3114

3115

3116

3117

3118

3119

3120

3121

3122

3123

3124

3125

3126

3127

3128

3129

3130

3131

3132

3133

3134

3135

3136

3137

3138

3139

3140

3141

3142

3143

3144

3145

3146

3147

3148

3149

3150

3151

3152

3153

3154

3155

3156

3157

3158

3159

3160

3161

3162

3163

3164

3165

3166

3167

3168

3169

3170

3171

3172

3173

3174

3175

3176

3177

3178

3179

3180

3181

3182

3183

3184

3185

3186

3187

3188

3189

3190

3191

3192

3193

3194

3195

3196

3197

3198

3199

3200

3201

3202

3203

3204

3205

3206

3207

3208

3209

3210

3211

3212

3213

3214

3215

3216

3217

3218

3219

3220

3221

3222

3223

3224

3225

3226

3227

3228

3229

3230

3231

3232

3233

3234

3235

3236

3237

3238

3239

3240

3241

3242

3243

3244

3245

3246

3247

3248

3249

3250

3251

3252

3253

3254

3255

3256

3257

3258

3259

3260

3261

3262

3263

3264

3265

3266

3267

3268

3269

3270

3271

3272

3273

3274

3275

3276

3277

3278

3279

3280

3281

3282

3283

3284

3285

3286

3287

3288

3289

3290

3291

3292

3293

3294

3295

3296

3297

3298

3299

3300

3301

3302

3303

3304

3305

3306

3307

3308

3309

3310

3311

3312

3313

3314

3315

3316

3317

3318

3319

3320

3321

3322

3323

3324

3325

3326

3327

3328

3329

3330

3331

3332

3333

3334

3335

3336

3337

3338

3339

3340

3341

3342

3343

3344

3345

3346

3347

3348

3349

3350

3351

3352

3353

3354

3355

3356

3357

3358

3359

3360

3361

3362

3363

3364

3365

3366

3367

3368

3369

3370

3371

3372

3373

3374

3375

3376

3377

3378

3379

3380

3381

3382

3383

3384

3385

3386

3387

3388

3389

3390

3391

3392

3393

3394

3395

3396

3397

3398

3399

3400

3401

3402

3403

3404

3405

3406

3407

3408

3409

3410

3411

3412

3413

3414

3415

3416

3417

3418

3419

3420

3421

3422

3423

3424

3425

3426

3427

3428

3429

3430

3431

3432

3433

3434

3435

3436

3437

3438

3439

3440

3441

3442

3443

3444

3445

3446

3447

3448

3449

3450

3451

3452

3453

3454

3455

3456

3457

3458

3459

3460

3461

3462

3463

3464

3465

3466

3467

3468

3469

3470

3471

3472

3473

3474

3475

3476

3477

3478

3479

3480

3481

3482

3483

3484

3485

3486

3487

3488

3489

3490

3491

3492

3493

3494

3495

3496

3497

3498

3499

3500

3501

3502

3503

3504

3505

3506

3507

3508

3509

3510

3511

3512

3513

3514

3515

3516

3517

3518

3519

3520

3521

3522

3523

3524

3525

3526

3527

3528

3529

3530

3531

3532

3533

3534

3535

3536

3537

3538

3539

3540

3541

3542

3543

3544

3545

3546

3547

3548

3549

3550

3551

3552

3553

3554

3555

3556

3557

3558

3559

3560

3561

3562

3563

3564

3565

3566

3567

3568

3569

3570

3571

3572

3573

3574

3575

3576

3577

3578

3579

3580

3581

3582

3583

3584

3585

3586

3587

3588

3589

3590

3591

3592

3593

3594

3595

3596

3597

3598

3599

3600

3601

3602

3603

3604

3605

3606

3607

3608

3609

3610

3611

3612

3613

3614

3615

3616

3617

3618

3619

3620

3621

3622

3623

3624

3625

3626

3627

3628

3629

3630

3631

3632

3633

3634

3635

3636

3637

3638

3639

3640

3641

3642

3643

3644

3645

3646

3647

3648

3649

3650

3651

3652

3653

3654

3655

3656

3657

3658

3659

3660

3661

3662

3663

3664

3665

3666

3667

3668

3669

3670

3671

3672

3673

3674

3675

3676

3677

3678

3679

/\\* Copyright 2012 Mozilla Foundation

\*

\\* Licensed under the Apache License, Version 2.0 (the "License");

\\* you may not use this file except in compliance with the License.

\\* You may obtain a copy of the License at

\*

\\* http://www.apache.org/licenses/LICENSE-2.0

\*

\\* Unless required by applicable law or agreed to in writing, software

\\* distributed under the License is distributed on an "AS IS" BASIS,

\\* WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.

\\* See the License for the specific language governing permissions and

\\* limitations under the License.

\*/

/\*\*

\\* @module pdfjsLib

\*/

import{

AbortException,

AnnotationMode,

assert,

createPromiseCapability,

getVerbosityLevel,

info,

isNodeJS,

makeObj,

noopFn,

RenderingIntentFlag,

setVerbosityLevel,

shadow,

unreachable,

warn,

}from"../shared/util.js";

import{

AnnotationStorage,

PrintAnnotationStorage,

SerializableEmpty,

}from"./annotation\_storage.js";

import{

getDataProp,

getFactoryUrlProp,

getUrlProp,

getWorkerSrc,

isRefProxy,

LoopbackPort,

StatTimer,

}from"./api\_utils.js";

import{isDataScheme,isValidFetchUrl}from"./dom\_utils.js";

import{MessageHandler,wrapReason}from"../shared/message\_handler.js";

import{

NodeBinaryDataFactory,

NodeCanvasFactory,

NodeFilterFactory,

}from"display-node\_utils";

import{CanvasGraphics}from"./canvas.js";

import{createCanvasTrackers}from"./canvas\_dependency\_tracker.js";

import{DOMBinaryDataFactory}from"display-binary\_data\_factory";

import{DOMCanvasFactory}from"./dom\_canvas\_factory.js";

import{DOMFilterFactory}from"./dom\_filter\_factory.js";

import{FontLoader}from"./font\_loader.js";

import{getNetworkStream}from"display-network\_stream";

import{GlobalWorkerOptions}from"./worker\_options.js";

import{MathClamp}from"../shared/math\_clamp.js";

import{Metadata}from"./metadata.js";

import{ObjectHandler}from"./object\_handler.js";

import{OptionalContentConfig}from"./optional\_content\_config.js";

import{OutputScale}from"./output\_scale.js";

import{PagesMapper}from"./pages\_mapper.js";

import{PageViewport}from"./page\_viewport.js";

import{PDFDataTransportStream}from"./transport\_stream.js";

import{PDFObjects}from"./pdf\_objects.js";

import{RendererWorker}from"./renderer\_worker\_proxy.js";

import{RenderingCancelledException}from"./display\_utils.js";

import{TextLayer}from"./text\_layer.js";

import{XfaText}from"./xfa\_text.js";

constRENDERING\_CANCELLED\_TIMEOUT=100;// ms

/\*\*

\\* @import {

\\* CatalogAttachmentContent,

\\* CatalogAttachment

\\* } from "../core/catalog.js";

\*/

/\*\*

\\* @typedef { Int8Array \| Uint8Array \| Uint8ClampedArray \|

\\* Int16Array \| Uint16Array \|

\\* Int32Array \| Uint32Array \| Float32Array \|

\\* Float64Array

\\* } TypedArray

\*/

/\*\*

\\* @typedef {object} RefProxy

\\* @property {number} num

\\* @property {number} gen

\*/

/\*\*

\\* Document initialization / loading parameters object.

\\* @typedef {object} DocumentInitParameters

\\* @property {string \| URL} \[url\] - The URL of the PDF.

\\* @property {TypedArray \| ArrayBuffer \| Array<number> \| string} \[data\] -

\\* Binary PDF data.

\\* Use TypedArrays (Uint8Array) to improve the memory usage. If PDF data is

\\* BASE64-encoded, use \`atob()\` to convert it to a binary string first.

\*

\\* NOTE: If TypedArrays are used they will generally be transferred to the

\\* worker-thread. This will help reduce main-thread memory usage, however

\\* it will take ownership of the TypedArrays.

\\* @property {object} \[httpHeaders\] - Basic authentication headers.

\\* @property {boolean} \[withCredentials\] - Indicates whether or not

\\* cross-site Access-Control requests should be made using credentials such

\\* as cookies or authorization headers. The default is \`false\`.

\\* @property {string} \[password\] - For decrypting password-protected PDFs.

\\* @property {PDFDataRangeTransport} \[range\] - Allows for using a custom range

\\* transport implementation.

\\* @property {number} \[rangeChunkSize\] - Specify maximum number of bytes fetched

\\* per range request. The default value is 65536 (= 2^16).

\\* @property {PDFWorker} \[worker\] - The worker that will be used for loading and

\\* parsing the PDF data.

\\* @property {number} \[verbosity\] - Controls the logging level; the constants

\\* from {@link VerbosityLevel} should be used.

\\* @property {string} \[docBaseUrl\] - The base URL of the document, used when

\\* attempting to recover valid absolute URLs for annotations, and outline

\\* items, that (incorrectly) only specify relative URLs.

\\* @property {string} \[cMapUrl\] - The URL where the predefined Adobe CMaps are

\\* located. Include the trailing slash.

\\* @property {boolean} \[cMapPacked\] - Specifies if the Adobe CMaps are binary

\\* packed or not. The default value is \`true\`.

\\* @property {string} \[iccUrl\] - The URL where the predefined ICC profiles are

\\* located. Include the trailing slash.

\\* @property {boolean} \[useSystemFonts\] - When \`true\`, fonts that aren't

\\* embedded in the PDF document will fallback to a system font.

\\* The default value is \`true\` in web environments and \`false\` in Node.js;

\\* unless \`disableFontFace === true\` in which case this defaults to \`false\`

\\* regardless of the environment (to prevent completely broken fonts).

\\* @property {string} \[standardFontDataUrl\] - The URL where the standard font

\\* files are located. Include the trailing slash.

\\* @property {string} \[wasmUrl\] - The URL where the wasm files are located.

\\* Include the trailing slash.

\\* @property {boolean} \[useWorkerFetch\] - Enable using the Fetch API in the

\\* worker-thread when reading built-in CMap files, ICC profiles, standard

\\* font files, and wasm files. If \`true\`, the \`BinaryDataFactory\` option is

\\* ignored.

\\* In web environments, this defaults to \`true\` when using the default

\\* \`BinaryDataFactory\`, packed CMaps, and valid fetch URLs for all four

\\* resources. It defaults to \`false\` in Node.js.

\\* @property {boolean} \[useWasm\] - Attempt to use WebAssembly in order to

\\* improve e.g. image decoding performance.

\\* The default value is \`true\`.

\\* @property {boolean} \[isOffscreenCanvasSupported\] - Determines if we can use

\\* \`OffscreenCanvas\` in the worker. Primarily used to improve performance of

\\* image conversion/rendering.

\\* The default value is \`true\` in web environments and \`false\` in Node.js.

\\* @property {boolean} \[isImageDecoderSupported\] - Determines if we can use

\\* \`ImageDecoder\` in the worker. Primarily used to improve performance of

\\* image conversion/rendering.

\\* The default value is \`true\` in web environments and \`false\` in Node.js.

\\* @property {number} \[canvasMaxAreaInBytes\] - The integer value is used to

\\* know when an image must be resized (uses \`OffscreenCanvas\` in the worker).

\\* If it's -1 then a possibly slow algorithm is used to guess the max value.

\\* @property {boolean} \[disableFontFace\] - By default fonts are converted to

\\* OpenType fonts and loaded via the Font Loading API or \`@font-face\` rules.

\\* If disabled, fonts will be rendered using a built-in font renderer that

\\* constructs the glyphs with primitive path commands.

\\* The default value is \`false\` in web environments and \`true\` in Node.js.

\\* @property {boolean} \[fontExtraProperties\] - Include additional properties,

\\* which are unused during rendering of PDF documents, when exporting the

\\* parsed font data from the worker-thread. This may be useful for debugging

\\* purposes (and backwards compatibility), but note that it will lead to

\\* increased memory usage. The default value is \`false\`.

\\* @property {boolean} \[debugTextLayerFonts\] - When true, the glyphs of the

\\* text layer fonts are the outlines of their boxes. This may be useful for

\\* debugging purposes. The default value is \`false\`.

\\* @property {boolean} \[enableXfa\] - Render Xfa forms if any.

\\* The default value is \`false\`.

\\* @property {HTMLDocument} \[ownerDocument\] - Specify an explicit document

\\* context to create elements with and to load resources, such as fonts,

\\* into. Defaults to the current document.

\\* NOTE: Worker rendering is disabled when this is set to a custom document.

\\* @property {boolean} \[disableRange\] - Disable range request loading of PDF

\\* files. When enabled, and if the server supports partial content requests,

\\* then the PDF will be fetched in chunks. The default value is \`false\`.

\\* @property {boolean} \[disableStream\] - Disable streaming of PDF file data.

\\* By default PDF.js attempts to load PDF files in chunks. The default value

\\* is \`false\`.

\\* @property {boolean} \[disableAutoFetch\] - Disable pre-fetching of PDF file

\\* data. When range requests are enabled PDF.js will automatically keep

\\* fetching more data even if it isn't needed to display the current page.

\\* The default value is \`false\`.

\*

\\* NOTE: It is also necessary to disable streaming, see above, in order for

\\* disabling of pre-fetching to work correctly.

\\* @property {boolean} \[pdfBug\] - Enables special hooks for debugging PDF.js

\\* (see \`web/debugger.js\`). The default value is \`false\`.

\\* @property {object} \[CanvasFactory\] - The factory that will be used when

\\* creating canvases. The default value is {DOMCanvasFactory}.

\\* @property {object} \[FilterFactory\] - The factory that will be used to

\\* create SVG filters when rendering some images on the main canvas.

\\* The default value is {DOMFilterFactory}.

\\* @property {object} \[BinaryDataFactory\] - The factory that will be used when

\\* falling back to reading built-in CMap files, ICC profiles, standard font

\\* files, and wasm files in the main-thread.

\\* The default value is {DOMBinaryDataFactory}.

\\* @property {boolean} \[enableHWA\] - Enables hardware acceleration for

\\* rendering. The default value is \`true\`.

\\* @property {boolean} \[enableWebGPU\] - Enables WebGPU rendering.

\\* The default value is \`true\`.

\\* @property {object} \[pagesMapper\] - The pages mapper that will be used to map

\\* page ids and page numbers. It's used when the page order is changed or some

\\* pages are removed, cloned, etc.

\\* @property {boolean} \[disableWorkerRendering\] - Disables worker rendering.

\\* Worker rendering requires \`GlobalWorkerOptions.rendererSrc\` or a nonempty

\\* \`GlobalWorkerOptions.rendererPorts\` array. If unavailable or initialization

\\* fails, pages render on the main thread. The default is \`false\`.

\*/

/\*\*

\\* This is the main entry point for loading a PDF and interacting with it.

\*

\\* NOTE: If a URL is used to fetch the PDF data a standard Fetch API call (or

\\* XHR as fallback) is used, which means it must follow same origin rules,

\\* e.g. no cross-domain requests without CORS.

\\* @param {DocumentInitParameters} src - Parameter object.

\\* @returns {PDFDocumentLoadingTask}

\*/

functiongetDocument(src={}){

consttask=newPDFDocumentLoadingTask();

const{ docId }=task;

consturl=src.url ? getUrlProp(src.url) : null;

constdata=src.data ? getDataProp(src.data) : null;

consthttpHeaders=src.httpHeaders\|\|null;

constwithCredentials=src.withCredentials===true;

constpassword=src.password??null;

constrangeTransport=

src.rangeinstanceofPDFDataRangeTransport ? src.range : null;

constrangeChunkSize=

(typeofPDFJSDev==="undefined"\|\|!PDFJSDev.test("MOZCENTRAL"))&&

Number.isInteger(src.rangeChunkSize)&&

src.rangeChunkSize>0

? src.rangeChunkSize

: 2\*\*16;

letworker=src.workerinstanceofPDFWorker ? src.worker : null;

constverbosity=src.verbosity;

// Ignore "data:"-URLs, since they can't be used to recover valid absolute

// URLs anyway. We want to avoid sending them to the worker-thread, since

// they contain the \*entire\* PDF document and can thus be arbitrarily long.

constdocBaseUrl=

typeofsrc.docBaseUrl==="string"&&!isDataScheme(src.docBaseUrl)

? src.docBaseUrl

: null;

constcMapUrl=getFactoryUrlProp(src.cMapUrl);

constcMapPacked=src.cMapPacked!==false;

consticcUrl=getFactoryUrlProp(src.iccUrl);

conststandardFontDataUrl=getFactoryUrlProp(src.standardFontDataUrl);

constwasmUrl=getFactoryUrlProp(src.wasmUrl);

constisOffscreenCanvasSupported=

typeofsrc.isOffscreenCanvasSupported==="boolean"

? src.isOffscreenCanvasSupported

: !isNodeJS;

constisImageDecoderSupported=

typeofsrc.isImageDecoderSupported==="boolean"

? src.isImageDecoderSupported

: !isNodeJS;

constcanvasMaxAreaInBytes=Number.isInteger(src.canvasMaxAreaInBytes)

? src.canvasMaxAreaInBytes

: -1;

constdisableFontFace=

typeofsrc.disableFontFace==="boolean" ? src.disableFontFace : isNodeJS;

constfontExtraProperties=src.fontExtraProperties===true;

constdebugTextLayerFonts=src.debugTextLayerFonts===true;

constenableXfa=src.enableXfa===true;

constownerDocument=src.ownerDocument\|\|globalThis.document;

constdisableRange=src.disableRange===true;

constdisableStream=src.disableStream===true;

constdisableAutoFetch=src.disableAutoFetch===true;

constpdfBug=src.pdfBug===true;

constCanvasFactory=

src.CanvasFactory\|\|

(typeofPDFJSDev!=="undefined"&&PDFJSDev.test("GENERIC")&&isNodeJS

? NodeCanvasFactory

: DOMCanvasFactory);

constFilterFactory=

src.FilterFactory\|\|

(typeofPDFJSDev!=="undefined"&&PDFJSDev.test("GENERIC")&&isNodeJS

? NodeFilterFactory

: DOMFilterFactory);

constBinaryDataFactory=

src.BinaryDataFactory\|\|

(typeofPDFJSDev!=="undefined"&&PDFJSDev.test("GENERIC")&&isNodeJS

? NodeBinaryDataFactory

: DOMBinaryDataFactory);

constenableHWA=src.enableHWA!==false;

constenableWebGPU=src.enableWebGPU!==false;

constuseWasm=src.useWasm!==false;

constpagesMapper=src.pagesMapper\|\|newPagesMapper();

// Parameters only intended for development/testing purposes.

conststyleElement=

typeofPDFJSDev==="undefined"\|\|PDFJSDev.test("TESTING")

? src.styleElement

: null;

// Parameters whose default values depend on other parameters.

constuseSystemFonts=

typeofsrc.useSystemFonts==="boolean"

? src.useSystemFonts

: !isNodeJS&&!disableFontFace;

constuseWorkerFetch=

(typeofPDFJSDev!=="undefined"&&PDFJSDev.test("MOZCENTRAL"))\|\|

(typeofsrc.useWorkerFetch==="boolean"

? src.useWorkerFetch

: !!(

BinaryDataFactory===DOMBinaryDataFactory&&

cMapUrl&&

cMapPacked&&

iccUrl&&

standardFontDataUrl&&

wasmUrl&&

isValidFetchUrl(cMapUrl,document.baseURI)&&

isValidFetchUrl(iccUrl,document.baseURI)&&

isValidFetchUrl(standardFontDataUrl,document.baseURI)&&

isValidFetchUrl(wasmUrl,document.baseURI)

));

constdisableWorkerRendering=

src.disableWorkerRendering===true\|\|

!isOffscreenCanvasSupported\|\|

ownerDocument!==globalThis.document\|\|

!!styleElement\|\|

!RendererWorker.isAvailable;

// Set the main-thread verbosity level.

setVerbosityLevel(verbosity);

// Ensure that the various factories can be initialized, when necessary,

// since the user may provide \*custom\* ones.

consttransportFactory={

canvasFactory: newCanvasFactory({ ownerDocument, enableHWA }),

filterFactory: newFilterFactory({ docId, ownerDocument }),

binaryDataFactory:

(typeofPDFJSDev!=="undefined"&&PDFJSDev.test("MOZCENTRAL"))\|\|

useWorkerFetch

? null

: newBinaryDataFactory({

cMapUrl,

iccUrl,

standardFontDataUrl,

wasmUrl,

}),

};

if(!worker){

// Worker was not provided -- creating and owning our own. If message port

// is specified in global worker options, using it.

worker=PDFWorker.create({

verbosity,

port: GlobalWorkerOptions.workerPort,

});

task.\_worker=worker;

}

if(!disableWorkerRendering){

constrendererWorker=RendererWorker.create({

verbosity,

enableHWA,

enableWebGPU,

ports: GlobalWorkerOptions.rendererPorts,

});

// Document loading does not wait for renderer startup.

rendererWorker.promise.catch(reason=>{

if(!rendererWorker.destroyed){

warn(\`Renderer worker disabled: ${reason.message}\`);

rendererWorker.destroy();

}

});

task.\_rendererWorker=rendererWorker;

}

constdocParams={

docId,

apiVersion:

typeofPDFJSDev!=="undefined"&&!PDFJSDev.test("TESTING")

? PDFJSDev.eval("BUNDLE\_VERSION")

: null,

data,

password,

disableAutoFetch,

rangeChunkSize,

docBaseUrl,

enableXfa,

evaluatorOptions: {

disableFontFace,

ignoreErrors: true,

isOffscreenCanvasSupported,

isImageDecoderSupported,

canvasMaxAreaInBytes,

fontExtraProperties,

debugTextLayerFonts,

useSystemFonts,

useWasm,

useWorkerFetch,

cMapUrl,

cMapPacked,

iccUrl,

standardFontDataUrl,

wasmUrl,

},

};

consttransportParams={

ownerDocument,

pdfBug,

styleElement,

rendererWorker: task.\_rendererWorker,

enableWebGPU,

loadingParams: {

debugTextLayerFonts,

disableAutoFetch,

enableXfa,

},

};

worker.promise

.then(function(){

if(worker.destroyed){

thrownewError("Worker was destroyed");

}

constworkerIdPromise=worker.messageHandler.sendWithPromise(

"GetDocRequest",

docParams,

data ? \[data.buffer\] : null

);

letnetworkStream;

if(data){

// The entire PDF was provided, no \`networkStream\` necessary.

}elseif(rangeTransport){

networkStream=newPDFDataTransportStream({

pdfDataRangeTransport: rangeTransport,

disableRange,

disableStream,

});

}elseif(url){

if(typeofPDFJSDev!=="undefined"&&PDFJSDev.test("MOZCENTRAL")){

thrownewError("Not implemented: NetworkStream");

}

constNetworkStream=getNetworkStream(url);

networkStream=newNetworkStream({

url,

httpHeaders,

withCredentials,

rangeChunkSize,

disableRange,

disableStream,

});

}else{

thrownewError(

"getDocument - expected either \`data\`, \`range\`, or \`url\` parameter."

);

}

returnworkerIdPromise.then(workerId=>{

if(worker.destroyed){

thrownewError("Worker was destroyed");

}

constmessageHandler=newMessageHandler(docId,workerId,worker.port);

consttransport=newWorkerTransport(

messageHandler,

task,

networkStream,

transportParams,

transportFactory,

pagesMapper

);

task.\_transport=transport;

if(task.destroyed){

// \`destroy()\` was called during the worker handshake; the orderly

// shutdown (including the "Terminate" message) will be issued

// through the transport once destroy resumes.

thrownewError("Loading aborted");

}

messageHandler.send("Ready",null);

});

})

.catch(task.\_capability.reject)

.finally(task.\_setupCapability.resolve);

returntask;

}

/\*\*

\\* @typedef {object} OnProgressParameters

\\* @property {number} loaded - Currently loaded number of bytes.

\\* @property {number} total - Total number of bytes in the PDF file.

\\* @property {number} percent - Currently loaded percentage, as an integer value

\\* in the \[0, 100\] range. If \`total\` is undefined, the percentage is \`NaN\`.

\*/

/\*\*

\\* The loading task controls the operations required to load a PDF document

\\* (such as network requests) and provides a way to listen for completion,

\\* after which individual pages can be rendered.

\*/

classPDFDocumentLoadingTask{

static #docId =0;

/\*\*

\\* @private

\*/

\_capability=createPromiseCapability();

/\*\*

\\* Resolves once the load-time setup chain has settled, regardless of

\\* outcome; used by \`destroy()\` to wait until \`\_transport\` is either set

\\* or definitely never going to be.

\\* @private

\*/

\_setupCapability=createPromiseCapability();

/\*\*

\\* @private

\*/

\_transport=null;

/\*\*

\\* @private

\*/

\_worker=null;

/\*\*

\\* @private

\*/

\_rendererWorker=null;

/\*\*

\\* Unique identifier for the document loading task.

\\* @type {string}

\*/

docId=\`d${PDFDocumentLoadingTask.#docId++}\`;

/\*\*

\\* Whether the loading task is destroyed or not.

\\* @type {boolean}

\*/

destroyed=false;

/\*\*

\\* Callback to request a password if a wrong or no password was provided.

\\* The callback receives two parameters: a function that should be called

\\* with the new password, and a reason (see {@link PasswordResponses}).

\\* @type {Function}

\*/

onPassword=null;

/\*\*

\\* Callback to be able to monitor the loading progress of the PDF file

\\* (necessary to implement e.g. a loading bar).

\\* The callback receives an {@link OnProgressParameters} argument.

\\* @type {Function}

\*/

onProgress=null;

/\*\*

\\* Promise for document loading task completion.

\\* @type {Promise<PDFDocumentProxy>}

\*/

getpromise(){

returnthis.\_capability.promise;

}

/\*\*

\\* Abort all network requests and destroy the worker.

\\* @returns {Promise<void>} A promise that is resolved when destruction is

\\* completed.

\*/

asyncdestroy(){

this.destroyed=true;

try{

// \`\_pendingDestroy\` must be set synchronously, before any \`await\`,

// so subsequent \`PDFWorker.create()\` calls on the shared \`workerPort\`

// observe it and throw (see issue 16777).

if(this.\_worker?.port){

this.\_worker.\_pendingDestroy=true;

}

// Wait for the load-time setup chain to settle so \`\_transport\` is set

// (when applicable) before we tear down. This is what guarantees the

// "Terminate" message gets sent through \`WorkerTransport.destroy\` if

// \`destroy\` races with the initial worker handshake.

awaitthis.\_setupCapability.promise;

awaitthis.\_transport?.destroy();

}catch(ex){

if(this.\_worker?.port){

deletethis.\_worker.\_pendingDestroy;

}

throwex;

}finally{

// Release supplied workers even if transport destruction fails.

this.\_rendererWorker?.destroy();

this.\_rendererWorker=null;

}

this.\_transport=null;

this.\_worker?.destroy();

this.\_worker=null;

}

/\*\*

\\* Attempt to fetch the raw data of the PDF document, when e.g.

\\* \- An exception was thrown during document initialization.

\\* \- An \`onPassword\` callback is delaying initialization.

\\* @returns {Promise<Uint8Array>}

\*/

asyncgetData(){

returnthis.\_transport.getData();

}

}

/\*\*

\\* Abstract class to support range requests file loading.

\*

\\* NOTE: The TypedArrays passed to the constructor and relevant methods below

\\* will generally be transferred to the worker-thread. This will help reduce

\\* main-thread memory usage, however it will take ownership of the TypedArrays.

\*/

classPDFDataRangeTransport{

#capability =createPromiseCapability();

#listener =null;

/\*\*

\\* @param {number} length

\\* @param {Uint8Array\|null} initialData

\\* @param {boolean} \[progressiveDone\]

\\* @param {string} \[contentDispositionFilename\]

\*/

constructor(

length,

initialData,

progressiveDone=false,

contentDispositionFilename=null

){

this.length=length;

this.initialData=initialData;

this.progressiveDone=progressiveDone;

this.contentDispositionFilename=contentDispositionFilename;

}

/\*\*

\\* @param {number} begin

\\* @param {Uint8Array\|null} chunk

\*/

onDataRange(begin,chunk){

this.#listener({type: "range", begin, chunk });

}

/\*\*

\\* @param {Uint8Array\|null} chunk

\*/

onDataProgressiveRead(chunk){

this.#capability.promise.then(()=>{

this.#listener({type: "progressiveRead", chunk });

});

}

onDataProgressiveDone(){

this.#capability.promise.then(()=>{

this.#listener({type: "progressiveDone"});

});

}

transportReady(listener){

this.#listener =listener;

this.#capability.resolve();

}

/\*\*

\\* @param {number} begin

\\* @param {number} end

\*/

requestDataRange(begin,end){

unreachable("Abstract method PDFDataRangeTransport.requestDataRange");

}

abort(){}

}

/\*\*

\\* @typedef {object} SaveDocumentParameters

\\* @property {function(Array<object>): Promise<Uint8Array \| null>} \[printToPDF\]

\\* Firefox-only callback receiving ordered \`{ data }\` entries. Returns a PDF

\\* with one page per entry, or \`null\`. Place each appearance within

\\* \`\[0, 0, data.width, data.height\]\` in points.

\\* @property {boolean \| "non-forms"} \[flatten\] - Draw visible annotation

\\* appearances into page content where possible. Keep links, file attachments

\\* and media annotations interactive. With \`true\`, also flatten widgets

\\* and remove widgets hidden for \`intent\`, except barcodes. Keep visible

\\* widgets without drawable appearances. Remove AcroForm if this removes all

\\* page widgets, unless SigFlags declares signatures. With \`"non-forms"\`, keep

\\* widgets and AcroForm. Ignored for pure XFA documents. Defaults to \`false\`.

\\* @property {"display" \| "print"} \[intent\] - Visibility to use when flattening

\\* annotations. The default value is \`"print"\`. Ignored unless \`flatten\` is

\\* enabled. Document scripts are not executed. Callers handle WillPrint

\\* before saving and DidPrint afterward for scripted print changes.

\*/

/\*\*

\\* Proxy to a \`PDFDocument\` in the worker thread.

\*/

classPDFDocumentProxy{

constructor(pdfInfo,transport){

this.\_pdfInfo=pdfInfo;

this.\_transport=transport;

if(

typeofPDFJSDev==="undefined"\|\|

PDFJSDev.test("TESTING \|\| INTERNAL\_VIEWER")

){

// For the PDF debugger.

Object.defineProperty(this,"getRawData",{

value: data=>this.\_transport.getRawData(data),

});

}

if(typeofPDFJSDev==="undefined"\|\|PDFJSDev.test("TESTING")){

// For testing purposes.

Object.defineProperty(this,"getNetworkStreamName",{

value: ()=>this.\_transport.getNetworkStreamName(),

});

Object.defineProperty(this,"getXFADatasets",{

value: ()=>this.\_transport.getXFADatasets(),

});

Object.defineProperty(this,"getStartXRefPos",{

value: ()=>this.\_transport.getStartXRefPos(),

});

Object.defineProperty(this,"getAnnotArray",{

value: pageIndex=>this.\_transport.getAnnotArray(pageIndex),

});

}

}

/\*\*

\\* @type {PagesMapper} The pages mapper instance.

\*/

getpagesMapper(){

returnthis.\_transport.pagesMapper;

}

/\*\*

\\* @type {AnnotationStorage} Storage for annotation data in forms.

\*/

getannotationStorage(){

returnthis.\_transport.annotationStorage;

}

/\*\*

\\* @type {object} The canvas factory instance.

\*/

getcanvasFactory(){

returnthis.\_transport.canvasFactory;

}

/\*\*

\\* @type {object} The filter factory instance.

\*/

getfilterFactory(){

returnthis.\_transport.filterFactory;

}

/\*\*

\\* @type {number} Total number of pages in the PDF file.

\*/

getnumPages(){

returnthis.\_pdfInfo.numPages;

}

/\*\*

\\* @type {Array<string \| null>} A (not guaranteed to be) unique ID to identify

\\* the PDF document.

\\* NOTE: The first element will always be defined for all PDF documents,

\\* whereas the second element is only defined for \*modified\* PDF documents.

\*/

getfingerprints(){

returnthis.\_pdfInfo.fingerprints;

}

/\*\*

\\* @type {boolean} True if only XFA form.

\*/

getisPureXfa(){

returnshadow(this,"isPureXfa",!!this.\_transport.\_htmlForXfa);

}

/\*\*

\\* NOTE: This is (mostly) intended to support printing of XFA forms.

\\* @type {object \| null} An object representing a HTML tree structure

\\* to render the XFA, or \`null\` when no XFA form exists.

\*/

getallXfaHtml(){

returnthis.\_transport.\_htmlForXfa;

}

/\*\*

\\* @param {number} pageNumber - The page number to get. The first page is 1.

\\* @returns {Promise<PDFPageProxy>} A promise that is resolved with

\\* a {@link PDFPageProxy} object.

\*/

getPage(pageNumber){

returnthis.\_transport.getPage(pageNumber);

}

/\*\*

\\* @param {RefProxy} ref - The page reference.

\\* @returns {Promise<number>} A promise that is resolved with the page index,

\\* starting from zero, that is associated with the reference.

\*/

getPageIndex(ref){

returnthis.\_transport.getPageIndex(ref);

}

/\*\*

\\* @returns {Promise<Map<string, Array<any>>>} A promise that is resolved

\\* with a mapping from named destinations to references.

\*

\\* This can be slow for large documents. Use \`getDestination\` instead.

\*/

getDestinations(){

returnthis.\_transport.getDestinations();

}

/\*\*

\\* @param {string} id - The named destination to get.

\\* @returns {Promise<Array<any> \| null>} A promise that is resolved with all

\\* information of the given named destination, or \`null\` when the named

\\* destination is not present in the PDF file.

\*/

getDestination(id){

returnthis.\_transport.getDestination(id);

}

/\*\*

\\* @returns {Promise<Array<string> \| null>} A promise that is resolved with

\\* an {Array} containing the page labels that correspond to the page

\\* indexes, or \`null\` when no page labels are present in the PDF file.

\*/

getPageLabels(){

returnthis.\_transport.getPageLabels();

}

/\*\*

\\* @returns {Promise<string>} A promise that is resolved with a {string}

\\* containing the page layout name.

\*/

getPageLayout(){

returnthis.\_transport.getPageLayout();

}

/\*\*

\\* @returns {Promise<string>} A promise that is resolved with a {string}

\\* containing the page mode name.

\*/

getPageMode(){

returnthis.\_transport.getPageMode();

}

/\*\*

\\* @returns {Promise<Map \| null>} A promise that is resolved with a {Map}

\\* containing the viewer preferences, or \`null\` when no viewer preferences

\\* are present in the PDF file.

\*/

getViewerPreferences(){

returnthis.\_transport.getViewerPreferences();

}

/\*\*

\\* @returns {Promise<Map \| null>} A promise that is resolved with a {Map}

\\* containing a destination or action, or \`null\` when no open action is

\\* present in the PDF.

\*/

getOpenAction(){

returnthis.\_transport.getOpenAction();

}

/\*\*

\\* @returns {Promise<Map<string, CatalogAttachment> \| null>}

\\* Promise that is resolved with a lookup table for mapping named

\\* attachments to their content.

\*/

getAttachments(){

returnthis.\_transport.getAttachments();

}

/\*\*

\\* @param {string} id

\\* Unique attachment identifier (required).

\\* @returns {Promise<CatalogAttachmentContent>}

\\* Promise that resolves to attachment content.

\*/

getAttachmentContent(id){

returnthis.\_transport.getAttachmentContent(id);

}

/\*\*

\\* @param {Set<number>} types - The annotation types to retrieve.

\\* @param {Set<number>} pageIndexesToSkip

\\* @returns {Promise<Array<object>>} A promise that is resolved with a list of

\\* annotations data.

\*/

getAnnotationsByType(types,pageIndexesToSkip){

returnthis.\_transport.getAnnotationsByType(types,pageIndexesToSkip);

}

/\*\*

\\* @returns {Promise<Map \| null>} A promise that is resolved with a {Map} with

\\* the JavaScript actions:

\\* \- from the name tree.

\\* \- from A or AA entries in the catalog dictionary.

\\* , or \`null\` if no JavaScript exists.

\*/

getJSActions(){

returnthis.\_transport.getDocJSActions();

}

/\*\*

\\* @typedef {object} OutlineNode

\\* @property {string} title

\\* @property {boolean} bold

\\* @property {boolean} italic

\\* @property {Uint8ClampedArray} color - The color in RGB format to use for

\\* display purposes.

\\* @property {string \| Array<any> \| null} dest

\\* @property {string \| null} url

\\* @property {string \| undefined} unsafeUrl

\\* @property {boolean \| undefined} newWindow

\\* @property {number \| undefined} count

\\* @property {Array<OutlineNode>} items

\*/

/\*\*

\\* @returns {Promise<Array<OutlineNode>>} A promise that is resolved with an

\\* {Array} that is a tree outline (if it has one) of the PDF file.

\*/

getOutline(){

returnthis.\_transport.getOutline();

}

/\*\*

\\* @typedef {object} GetOptionalContentConfigParameters

\\* @property {string} \[intent\] - Determines the optional content groups that

\\* are visible by default; valid values are:

\\* \- 'display' (viewable groups).

\\* \- 'print' (printable groups).

\\* \- 'any' (all groups).

\\* The default value is 'display'.

\*/

/\*\*

\\* @param {GetOptionalContentConfigParameters} \[params\] - Optional content

\\* config parameters.

\\* @returns {Promise<OptionalContentConfig>} A promise that is resolved with

\\* an {@link OptionalContentConfig} that contains all the optional content

\\* groups (assuming that the document has any).

\*/

getOptionalContentConfig({ intent ="display"}={}){

const{ renderingIntent }=this.\_transport.getRenderingIntent(intent);

returnthis.\_transport.getOptionalContentConfig(renderingIntent);

}

/\*\*

\\* @returns {Promise<Set<number> \| null>} A promise that is resolved with

\\* a {Set} that contains the permission flags for the PDF document,

\\* or \`null\` when no permissions are present in the PDF file.

\*/

getPermissions(){

returnthis.\_transport.getPermissions();

}

/\*\*

\\* @returns {Promise<{info: object, metadata: Metadata}>} A promise that is

\\* resolved with an {Object} that has \`info\` and \`metadata\` properties.

\\* \`info\` is an {Object} filled with anything available in the information

\\* dictionary and similarly \`metadata\` is a {Metadata} object with

\\* information from the metadata section of the PDF.

\*/

getMetadata(){

returnthis.\_transport.getMetadata();

}

/\*\*

\\* @typedef {object} MarkInfo

\\* Properties correspond to Table 321 of the PDF 32000-1:2008 spec.

\\* @property {boolean} Marked

\\* @property {boolean} UserProperties

\\* @property {boolean} Suspects

\*/

/\*\*

\\* @returns {Promise<MarkInfo \| null>} A promise that is resolved with

\\* a {MarkInfo} object that contains the MarkInfo flags for the PDF

\\* document, or \`null\` when no MarkInfo values are present in the PDF file.

\*/

getMarkInfo(){

returnthis.\_transport.getMarkInfo();

}

/\*\*

\\* @returns {Promise<Uint8Array>} A promise that is resolved with a

\\* {Uint8Array} containing the raw data of the PDF document.

\*/

getData(){

returnthis.\_transport.getData();

}

/\*\*

\\* @param {SaveDocumentParameters} \[params\] - Save parameters.

\\* @returns {Promise<Uint8Array<ArrayBuffer>>} A promise that is

\\* resolved with a {Uint8Array<ArrayBuffer>} containing the

\\* full data of the saved document.

\*/

saveDocument(params){

returnthis.\_transport.saveDocument(params);

}

/\*\*

\\* @typedef {object} PageInfo

\\* @property {null\|Uint8Array} \[document\]

\\* @property {ImageBitmap} \[image\] Image to insert as a synthetic page.

\\* @property {Array<Array<number>\|number>} \[includePages\]

\\* included ranges or indices.

\\* @property {Array<Array<number>\|number>} \[excludePages\]

\\* excluded ranges or indices.

\\* @property {Array<number>} \[pageIndices\] Explicit 0-based positions in the

\\* final document for pages contributed by this entry. If shorter than the

\\* filtered page list, the remaining pages are placed in the first free

\\* slots at extraction time. Positions must not overlap with those of

\\* other entries, and the union of all explicit/auto-filled positions

\\* across the call must form a dense \`\[0, N)\` range (where \`N\` is the\
\
\\* total page count of the final document) — sparse layouts leave empty\
\
\\* slots and are not supported. Cannot be combined with \`insertAfter\` on\
\
\\* the same entry, and must fully cover the filtered page list when any\
\
\\* entry in the same call specifies \`insertAfter\` (partial arrays are\
\
\\* rejected in that case).\
\
\\* @property {number} \[insertAfter\] 0-based index in the base sequential\
\
\\* sequence (the concatenation of entries that have neither \`pageIndices\`\
\
\\* nor \`insertAfter\`) after which to insert the pages. When every\
\
\\* contributing entry carries explicit \`pageIndices\`, this is interpreted\
\
\\* against that explicit layout instead, shifting any existing positions\
\
\\* beyond the insertion point to make room. Use \`-1\` to insert before\
\
\\* everything. Values beyond the current layout are clamped so the pages\
\
\\* are appended at the end. Cannot be combined with \`pageIndices\` on the\
\
\\* same entry.\
\
\*/\
\
/\*\*\
\
\\* @param {Array<PageInfo>} pageInfos - The pages to extract.\
\
\\* @param {Int32Array} \[copyLevels\] - For each viewer page, its rank among the\
\
\\* extracted pages sharing the same source page, or -1 if it isn't extracted.\
\
\\* This routes editor annotations when the viewer contains multiple copies\
\
\\* of a source page.\
\
\\* @param {object} \[options\]\
\
\\* @param {function(Array<object>): Promise<Uint8Array \| null>}\
\
\\* \[options.printToPDF\] - Generates appearances for edited annotations in\
\
\\* the extracted pages.\
\
\\* @param {boolean \| "non-forms"} \[options.flatten\] - Flatten extracted\
\
\\* annotations; see {@link SaveDocumentParameters}. The default value is\
\
\\* \`false\`.\
\
\\* @param {"display" \| "print"} \[options.intent\] - Visibility to use when\
\
\\* flattening; see {@link SaveDocumentParameters}. The default value is\
\
\\* \`"print"\`.\
\
\\* @returns {Promise<Uint8Array\|null>} The extracted PDF bytes, or \`null\`\
\
\\* if extraction fails.\
\
\*/\
\
extractPages(pageInfos,copyLevels=null,options={}){\
\
returnthis.\_transport.extractPages(pageInfos,copyLevels,options);\
\
}\
\
/\*\*\
\
\\* @returns {Promise<{ length: number }>} A promise that is resolved when the\
\
\\* document's data is loaded. It is resolved with an {Object} that contains\
\
\\* the \`length\` property that indicates size of the PDF data in bytes.\
\
\*/\
\
getDownloadInfo(){\
\
returnthis.\_transport.downloadInfoCapability.promise;\
\
}\
\
/\*\*\
\
\\* Cleans up resources allocated by the document on both the main and worker\
\
\\* threads.\
\
\*\
\
\\* NOTE: Do not, under any circumstances, call this method when rendering is\
\
\\* currently ongoing since that may lead to rendering errors.\
\
\\* @param {boolean} \[keepLoadedFonts\] - Let fonts remain attached to the DOM.\
\
\\* NOTE: This will increase persistent memory usage, hence don't use this\
\
\\* option unless absolutely necessary. The default value is \`false\`.\
\
\\* @returns {Promise} A promise that is resolved when clean-up has finished.\
\
\*/\
\
cleanup(keepLoadedFonts=false){\
\
returnthis.\_transport.startCleanup(keepLoadedFonts\|\|this.isPureXfa);\
\
}\
\
/\*\*\
\
\\* @param {RefProxy} ref - The page reference.\
\
\\* @returns {number \| null} The page number, if it's cached.\
\
\*/\
\
cachedPageNumber(ref){\
\
returnthis.\_transport.cachedPageNumber(ref);\
\
}\
\
/\*\*\
\
\\* @type {DocumentInitParameters} A subset of the current\
\
\\* {DocumentInitParameters}, which are needed in the viewer.\
\
\*/\
\
getloadingParams(){\
\
returnthis.\_transport.loadingParams;\
\
}\
\
/\*\*\
\
\\* @type {PDFDocumentLoadingTask} The loadingTask for the current document.\
\
\*/\
\
getloadingTask(){\
\
returnthis.\_transport.loadingTask;\
\
}\
\
/\*\*\
\
\\* @returns {Promise<Map<string, Array<object>> \| null>} A promise that is\
\
\\* resolved with a {Map} containing /AcroForm field data for the JS sandbox,\
\
\\* or \`null\` when no field data is present in the PDF file.\
\
\*/\
\
getFieldObjects(){\
\
returnthis.\_transport.getFieldObjects();\
\
}\
\
/\*\*\
\
\\* @returns {Promise<Array<object> \| null>} A promise that is resolved\
\
\\* with an {Array} of digital signature metadata (signerName, reason,\
\
\\* signingTime, byteRange, subFilter, …), or \`null\` when the document\
\
\\* has no signatures. The PKCS#7 blob and signed-data byte spans\
\
\\* needed for verification are fetched separately via\
\
\\* {@link PDFDocumentProxy.getSignatureData} so they don't ride the\
\
\\* worker boundary unless verification is actually requested.\
\
\*/\
\
getSignatures(){\
\
returnthis.\_transport.getSignatures();\
\
}\
\
/\*\*\
\
\\* @param {string} id Signature \`id\` from a {@link getSignatures} entry.\
\
\\* @returns {Promise<{ data: Uint8Array\[\], pkcs7: Uint8Array } \| null>}\
\
\\* The byte payload needed to verify the signature, or \`null\` if the\
\
\\* id is unknown.\
\
\*/\
\
getSignatureData(id){\
\
returnthis.\_transport.getSignatureData(id);\
\
}\
\
/\*\*\
\
\\* @returns {Promise<boolean>} A promise that is resolved with \`true\`\
\
\\* if some /AcroForm fields have JavaScript actions.\
\
\*/\
\
hasJSActions(){\
\
returnthis.\_transport.hasJSActions();\
\
}\
\
/\*\*\
\
\\* @returns {Promise<Array<string> \| null>} A promise that is resolved with an\
\
\\* {Array<string>} containing IDs of annotations that have a calculation\
\
\\* action, or \`null\` when no such annotations are present in the PDF file.\
\
\*/\
\
getCalculationOrderIds(){\
\
returnthis.\_transport.getCalculationOrderIds();\
\
}\
\
}\
\
/\*\*\
\
\\* Page getViewport parameters.\
\
\\* @typedef {object} GetViewportParameters\
\
\\* @property {number} scale - The desired scale of the viewport.\
\
\\* @property {number} \[rotation\] - The desired rotation, in degrees, of\
\
\\* the viewport. If omitted it defaults to the page rotation.\
\
\\* @property {number} \[offsetX\] - The horizontal, i.e. x-axis, offset.\
\
\\* The default value is \`0\`.\
\
\\* @property {number} \[offsetY\] - The vertical, i.e. y-axis, offset.\
\
\\* The default value is \`0\`.\
\
\\* @property {boolean} \[dontFlip\] - If true, the y-axis will not be\
\
\\* flipped. The default value is \`false\`.\
\
\*/\
\
/\*\*\
\
\\* Page getTextContent parameters.\
\
\\* @typedef {object} getTextContentParameters\
\
\\* @property {boolean} \[enableMarkedContent\] - When true include marked\
\
\\* content items in the items array of TextContent. The default is \`true\`.\
\
\\* @property {boolean} \[enableNormalization\] - When true the text is\
\
\\* normalized in the worker-thread. The default is \`true\`.\
\
\\* @property {boolean} \[includeTextLayerFonts\] - When true generate the fonts\
\
\\* used by {@link TextLayer}, and fit the text items to them. Only needed\
\
\\* for rendering a text layer. The default is \`false\`.\
\
\*/\
\
/\*\*\
\
\\* Page text content.\
\
\\* @typedef {object} TextContent\
\
\\* @property {Array<TextItem \| TextMarkedContent>} items - Array of\
\
\\* {@link TextItem} and {@link TextMarkedContent} objects. TextMarkedContent\
\
\\* items are included when enableMarkedContent is true.\
\
\\* @property {Record<string, TextStyle>} styles - {@link TextStyle} objects,\
\
\\* indexed by font name.\
\
\\* @property {string \| null} lang - The document /Lang attribute.\
\
\*/\
\
/\*\*\
\
\\* Page text content part.\
\
\\* @typedef {object} TextItem\
\
\\* @property {string} str - Text content.\
\
\\* @property {string} dir - Text direction: 'ttb', 'ltr' or 'rtl'.\
\
\\* @property {Float32Array} transform - Six-element transformation matrix.\
\
\\* @property {number} width - Width in device space.\
\
\\* @property {number} height - Height in device space.\
\
\\* @property {string} fontName - Font name used by PDF.js for converted font.\
\
\\* @property {boolean} hasEOL - Indicating if the text content is followed by a\
\
\\* line-break.\
\
\\* @property {number} \[letterSpacing\] - Additional letter spacing, in em.\
\
\\* @property {number} \[wordSpacing\] - Additional word spacing, in em.\
\
\\* @property {number} \[textLayerAdvance\] - Advance of the text in the generated\
\
\\* font, without the letter and word spacing, in em.\
\
\\* @property {string} \[textLayerLigature\] - OpenType feature that selects the\
\
\\* glyph for this span in the generated font.\
\
\\* @property {string} \[textLayerStr\] - Text with fixed-width spaces for\
\
\\* rendering with the generated font. It has the same length as \`str\`.\
\
\*/\
\
/\*\*\
\
\\* Page text marked content part.\
\
\\* @typedef {object} TextMarkedContent\
\
\\* @property {string} type - Either 'beginMarkedContent',\
\
\\* 'beginMarkedContentProps', or 'endMarkedContent'.\
\
\\* @property {string} id - The marked content identifier. Only used for type\
\
\\* 'beginMarkedContentProps'.\
\
\*/\
\
/\*\*\
\
\\* Text style.\
\
\\* @typedef {object} TextStyle\
\
\\* @property {number} ascent - Font ascent.\
\
\\* @property {number} descent - Font descent.\
\
\\* @property {boolean} vertical - Whether or not the text is in vertical mode.\
\
\\* @property {string} fontFamily - The possible font family.\
\
\\* @property {TextLayerFont} \[textLayerFont\] - The generated font for the text\
\
\\* layer, when available.\
\
\*/\
\
/\*\*\
\
\\* A font with empty glyphs, having the advances of the PDF font, and a line\
\
\\* height of one em. For a vertical font, they're the vertical advances.\
\
\\* @typedef {object} TextLayerFont\
\
\\* @property {string} name - Font family name.\
\
\\* @property {Uint8Array} data - TrueType font.\
\
\\* @property {number} ascent - Fraction of the em above the baseline.\
\
\\* @property {number} advanceScale - Multiplier from encoded to PDF advances.\
\
\*/\
\
/\*\*\
\
\\* Page annotation parameters.\
\
\\* @typedef {object} GetAnnotationsParameters\
\
\\* @property {string} \[intent\] - Determines the annotations that are fetched,\
\
\\* can be 'display' (viewable annotations), 'print' (printable annotations),\
\
\\* or 'any' (all annotations). The default value is 'display'.\
\
\*/\
\
/\*\*\
\
\\* Page render parameters.\
\
\\* @typedef {object} RenderParameters\
\
\\* @property {HTMLCanvasElement\|null} canvas - A DOM Canvas object. The default\
\
\\* value is the canvas associated with the \`canvasContext\` parameter if no\
\
\\* value is provided explicitly.\
\
\\* @property {PageViewport} viewport - Rendering viewport obtained by calling\
\
\\* the \`PDFPageProxy.getViewport\` method.\
\
\\* @property {CanvasRenderingContext2D} \[canvasContext\] - 2D context of a DOM\
\
\\* Canvas object for backwards compatibility; it is recommended to use the\
\
\\* \`canvas\` parameter instead.\
\
\\* If the context must absolutely be used to render the page, the canvas must\
\
\\* be null.\
\
\\* @property {string} \[intent\] - Rendering intent, can be 'display', 'print',\
\
\\* or 'any'. The default value is 'display'.\
\
\\* @property {number} \[annotationMode\] Controls which annotations are rendered\
\
\\* onto the canvas, for annotations with appearance-data; the values from\
\
\\* {@link AnnotationMode} should be used. The following values are supported:\
\
\\* \- \`AnnotationMode.DISABLE\`, which disables all annotations.\
\
\\* \- \`AnnotationMode.ENABLE\`, which includes all possible annotations (thus\
\
\\* it also depends on the \`intent\`-option, see above).\
\
\\* \- \`AnnotationMode.ENABLE\_FORMS\`, which excludes annotations that contain\
\
\\* interactive form elements (those will be rendered in the display layer).\
\
\\* \- \`AnnotationMode.ENABLE\_STORAGE\`, which includes all possible annotations\
\
\\* (as above) but where interactive form elements are updated with data\
\
\\* from the {@link AnnotationStorage}-instance; useful e.g. for printing.\
\
\\* The default value is \`AnnotationMode.ENABLE\`.\
\
\\* @property {Array<any>} \[transform\] - Additional transform, applied just\
\
\\* before viewport transform.\
\
\\* @property {CanvasGradient \| CanvasPattern \| string} \[background\] - Background\
\
\\* to use for the canvas.\
\
\\* Any valid \`canvas.fillStyle\` can be used: a \`DOMString\` parsed as CSS\
\
\\* <color> value, a \`CanvasGradient\` object (a linear or radial gradient) or\
\
\\* a \`CanvasPattern\` object (a repetitive image). The default value is\
\
\\* 'rgb(255,255,255)'.\
\
\*\
\
\\* NOTE: This option may be partially, or completely, ignored when the\
\
\\* \`pageColors\`-option is used.\
\
\\* @property {object} \[pageColors\] - Overwrites background and foreground colors\
\
\\* with user defined ones in order to improve readability in high contrast\
\
\\* mode.\
\
\\* @property {Promise<OptionalContentConfig>} \[optionalContentConfigPromise\] -\
\
\\* A promise that should resolve with an {@link OptionalContentConfig}\
\
\\* created from \`PDFDocumentProxy.getOptionalContentConfig\`. If \`null\`,\
\
\\* the configuration will be fetched automatically with the default visibility\
\
\\* states set.\
\
\\* @property {Map<string, HTMLCanvasElement>} \[annotationCanvasMap\] - Map some\
\
\\* annotation ids with canvases used to render them.\
\
\\* @property {PrintAnnotationStorage} \[printAnnotationStorage\]\
\
\\* @property {boolean} \[isEditing\] - Render the page in editing mode.\
\
\\* @property {boolean} \[recordImages\] - Record the location of images in the PDF\
\
\\* @property {boolean} \[recordOperations\] - Record the dependencies and bounding\
\
\\* boxes of all PDF operations that render onto the canvas.\
\
\\* @property {boolean} \[partialFrames\] - Emit partial renderings of the page\
\
\\* through \`RenderTask.onFrame\` while it is being drawn. Only has an effect\
\
\\* when the page is rendered in a renderer worker.\
\
\\* @property {OperationsFilter} \[operationsFilter\] - If provided, only\
\
\\* run for which this function returns \`true\`.\
\
\*/\
\
/\*\*\
\
\\* @callback OperationsFilter\
\
\\* @param {number} index - The index of the operation.\
\
\\* @param {PDFOperatorList} operatorList - The page operator list.\
\
\\* @returns {boolean} If false, the operation is ignored.\
\
\*/\
\
/\*\*\
\
\\* Page getOperatorList parameters.\
\
\\* @typedef {object} GetOperatorListParameters\
\
\\* @property {string} \[intent\] - Rendering intent, can be 'display', 'print',\
\
\\* or 'any'. The default value is 'display'.\
\
\\* @property {number} \[annotationMode\] Controls which annotations are included\
\
\\* in the operatorList, for annotations with appearance-data; the values from\
\
\\* {@link AnnotationMode} should be used. The following values are supported:\
\
\\* \- \`AnnotationMode.DISABLE\`, which disables all annotations.\
\
\\* \- \`AnnotationMode.ENABLE\`, which includes all possible annotations (thus\
\
\\* it also depends on the \`intent\`-option, see above).\
\
\\* \- \`AnnotationMode.ENABLE\_FORMS\`, which excludes annotations that contain\
\
\\* interactive form elements (those will be rendered in the display layer).\
\
\\* \- \`AnnotationMode.ENABLE\_STORAGE\`, which includes all possible annotations\
\
\\* (as above) but where interactive form elements are updated with data\
\
\\* from the {@link AnnotationStorage}-instance; useful e.g. for printing.\
\
\\* The default value is \`AnnotationMode.ENABLE\`.\
\
\\* @property {PrintAnnotationStorage} \[printAnnotationStorage\]\
\
\\* @property {boolean} \[isEditing\] - Render the page in editing mode.\
\
\*/\
\
/\*\*\
\
\\* Structure tree node. The root node will have a role "Root".\
\
\\* @typedef {object} StructTreeNode\
\
\\* @property {Array<StructTreeNode \| StructTreeContent>} children - Array of\
\
\\* {@link StructTreeNode} and {@link StructTreeContent} objects.\
\
\\* @property {string} role - element's role, already mapped if a role map exists\
\
\\* in the PDF.\
\
\\* @property {string} \[structId\] - A table header's structure element\
\
\\* identifier, i.e. its \`ID\` entry. Note that this is unrelated to the \`id\`\
\
\\* property of a {@link StructTreeContent} object.\
\
\\* @property {number} \[rowSpan\] - The number of rows spanned by a table cell.\
\
\\* @property {number} \[colSpan\] - The number of columns spanned by a table cell.\
\
\\* @property {Array<string>} \[headers\] - The \`structId\` values of the table\
\
\\* headers associated with a table cell.\
\
\\* @property {"Row" \| "Column" \| "Both"} \[scope\] - The cells to which a table\
\
\\* header applies.\
\
\\* @property {string} \[short\] - An abbreviated version of a table header's\
\
\\* content.\
\
\\* @property {string} \[summary\] - A summary of a table's purpose and structure.\
\
\*/\
\
/\*\*\
\
\\* Structure tree content.\
\
\\* @typedef {object} StructTreeContent\
\
\\* @property {string} type - either "content" for page and stream structure\
\
\\* elements or "object" for object references.\
\
\\* @property {string} id - unique id that will map to the text layer.\
\
\*/\
\
/\*\*\
\
\\* PDF page operator list.\
\
\\* @typedef {object} PDFOperatorList\
\
\\* @property {Array<number>} fnArray - Array containing the operator functions.\
\
\\* @property {Array<any>} argsArray - Array containing the arguments of the\
\
\\* functions.\
\
\*/\
\
/\*\*\
\
\\* Proxy to a \`PDFPage\` in the worker thread.\
\
\*/\
\
classPDFPageProxy{\
\
#pendingCleanup =false;\
\
#pagesMapper =null;\
\
static #idCounter =0;\
\
constructor(pageIndex,pageInfo,transport,pagesMapper,pdfBug=false){\
\
this.\_pageIndex=pageIndex;\
\
// Stable identifier for worker messages targeting this page proxy.\
\
this.\_id=PDFPageProxy.#idCounter++;\
\
this.\_pageInfo=pageInfo;\
\
this.\_transport=transport;\
\
this.\_stats=pdfBug ? newStatTimer() : null;\
\
this.\_pdfBug=pdfBug;\
\
/\\*\\* @type {PDFObjects} \*/\
\
this.commonObjs=transport.commonObjs;\
\
this.objs=newPDFObjects();\
\
this.\_intentStates=newMap();\
\
this.destroyed=false;\
\
this.recordedBBoxes=null;\
\
this.#pagesMapper =pagesMapper;\
\
this.imageCoordinates=null;\
\
}\
\
clone(id){\
\
constclone=newPDFPageProxy(\
\
id,\
\
this.\_pageInfo,\
\
this.\_transport,\
\
this.#pagesMapper,\
\
this.\_pdfBug\
\
);\
\
clone.clonedFromIndex=this.clonedFromIndex??this.\_pageIndex;\
\
this.\_transport.updatePage(clone);\
\
returnclone;\
\
}\
\
/\*\*\
\
\\* @type {number} Page number of the page. First page is 1.\
\
\*/\
\
getpageNumber(){\
\
returnthis.\_pageIndex+1;\
\
}\
\
/\*\*\
\
\\* @param {number} value - The page number to set. First page is 1.\
\
\*/\
\
setpageNumber(value){\
\
this.\_pageIndex=value-1;\
\
this.\_transport.updatePage(this);\
\
}\
\
/\*\*\
\
\\* @type {number} The number of degrees the page is rotated clockwise.\
\
\*/\
\
getrotate(){\
\
returnthis.\_pageInfo.rotate;\
\
}\
\
/\*\*\
\
\\* @type {RefProxy \| null} The reference that points to this page.\
\
\*/\
\
getref(){\
\
returnthis.\_pageInfo.ref;\
\
}\
\
/\*\*\
\
\\* @type {number} The default size of units in 1/72nds of an inch.\
\
\*/\
\
getuserUnit(){\
\
returnthis.\_pageInfo.userUnit;\
\
}\
\
/\*\*\
\
\\* @type {Array<number>} An array of the visible portion of the PDF page in\
\
\\* user space units \[x1, y1, x2, y2\].\
\
\*/\
\
getview(){\
\
returnthis.\_pageInfo.view;\
\
}\
\
/\*\*\
\
\\* @param {GetViewportParameters} params - Viewport parameters.\
\
\\* @returns {PageViewport} Contains 'width' and 'height' properties\
\
\\* along with transforms required for rendering.\
\
\*/\
\
getViewport({\
\
scale,\
\
rotation =this.rotate,\
\
offsetX =0,\
\
offsetY =0,\
\
dontFlip =false,\
\
}={}){\
\
returnnewPageViewport({\
\
viewBox: this.view,\
\
userUnit: this.userUnit,\
\
scale,\
\
rotation,\
\
offsetX,\
\
offsetY,\
\
dontFlip,\
\
});\
\
}\
\
/\*\*\
\
\\* @param {GetAnnotationsParameters} \[params\] - Annotation parameters.\
\
\\* @returns {Promise<Array<any>>} A promise that is resolved with an\
\
\\* {Array} of the annotation objects.\
\
\*/\
\
getAnnotations({ intent ="display"}={}){\
\
const{ renderingIntent }=this.\_transport.getRenderingIntent(intent);\
\
returnthis.\_transport.getAnnotations(this.\_pageIndex,renderingIntent);\
\
}\
\
/\*\*\
\
\\* @returns {Promise<Map \| null>} A promise that is resolved with a {Map} with\
\
\\* the JavaScript actions, or \`null\` if no JavaScript exists.\
\
\*/\
\
getJSActions(){\
\
returnthis.\_transport.getPageJSActions(this.\_pageIndex);\
\
}\
\
/\*\*\
\
\\* @type {object} The filter factory instance.\
\
\*/\
\
getfilterFactory(){\
\
returnthis.\_transport.filterFactory;\
\
}\
\
/\*\*\
\
\\* @type {DocumentInitParameters} A subset of the current\
\
\\* {DocumentInitParameters}, which are needed in the viewer.\
\
\*/\
\
getloadingParams(){\
\
returnthis.\_transport.loadingParams;\
\
}\
\
/\*\*\
\
\\* @type {boolean} True if only XFA form.\
\
\*/\
\
getisPureXfa(){\
\
returnshadow(this,"isPureXfa",!!this.\_transport.\_htmlForXfa);\
\
}\
\
/\*\*\
\
\\* @returns {Promise<object \| null>} A promise that is resolved with\
\
\\* an {Object} with a fake DOM object (a tree structure where elements\
\
\\* are {Object} with a name, attributes (class, style, ...), value and\
\
\\* children, very similar to a HTML DOM tree), or \`null\` if no XFA exists.\
\
\*/\
\
asyncgetXfa(){\
\
returnthis.\_transport.\_htmlForXfa?.children\[this.\_pageIndex\]\|\|null;\
\
}\
\
/\*\*\
\
\\* Begins the process of rendering a page to the desired context.\
\
\\* @param {RenderParameters} params - Page render parameters.\
\
\\* @returns {RenderTask} An object that contains a promise that is\
\
\\* resolved when the page finishes rendering.\
\
\*/\
\
render({\
\
canvasContext,\
\
canvas =canvasContext.canvas,\
\
viewport,\
\
intent ="display",\
\
annotationMode =AnnotationMode.ENABLE,\
\
transform =null,\
\
background =null,\
\
optionalContentConfigPromise =null,\
\
annotationCanvasMap =null,\
\
pageColors =null,\
\
printAnnotationStorage =null,\
\
isEditing =false,\
\
recordImages =false,\
\
recordOperations =false,\
\
partialFrames =false,\
\
operationsFilter =null,\
\
}){\
\
this.\_stats?.time("Overall");\
\
constintentArgs=this.\_transport.getRenderingIntent(\
\
intent,\
\
annotationMode,\
\
printAnnotationStorage,\
\
isEditing\
\
);\
\
const{ renderingIntent, cacheKey }=intentArgs;\
\
// If there was a pending destroy, cancel it so no cleanup happens during\
\
// this call to render.\
\
this.#pendingCleanup =false;\
\
optionalContentConfigPromise\|\|=\
\
this.\_transport.getOptionalContentConfig(renderingIntent);\
\
constintentState=this.\_intentStates.getOrInsertComputed(\
\
cacheKey,\
\
makeObj\
\
);\
\
// Ensure that a pending \`streamReader\` cancel timeout is always aborted.\
\
if(intentState.streamReaderCancelTimeout){\
\
clearTimeout(intentState.streamReaderCancelTimeout);\
\
intentState.streamReaderCancelTimeout=null;\
\
}\
\
constintentPrint=!!(renderingIntent&RenderingIntentFlag.PRINT);\
\
// If there's no displayReadyCapability yet, then the operatorList\
\
// was never requested before. Make the request and create the promise.\
\
if(!intentState.displayReadyCapability){\
\
intentState.displayReadyCapability=createPromiseCapability();\
\
intentState.operatorList={\
\
fnArray: \[\],\
\
argsArray: \[\],\
\
lastChunk: false,\
\
separateAnnots: null,\
\
};\
\
this.\_stats?.time("Page Request");\
\
this.\_pumpOperatorList(intentArgs);\
\
}\
\
constrecordForDebugger=!!(\
\
this.\_pdfBug&&globalThis.StepperManager?.enabled\
\
);\
\
constshouldRecordOperations=\
\
!!canvas&&\
\
!this.recordedBBoxes&&\
\
(recordOperations\|\|recordForDebugger);\
\
constshouldRecordImages=\
\
!!canvas&&!this.imageCoordinates&&recordImages;\
\
constcomplete=error=>{\
\
intentState.renderTasks.delete(internalRenderTask);\
\
if(shouldRecordOperations){\
\
const{ recordedBBoxes }=internalRenderTask;\
\
if(recordedBBoxes){\
\
internalRenderTask.stepper?.setOperatorBBoxes(\
\
recordedBBoxes,\
\
internalRenderTask.debugMetadata\
\
);\
\
if(recordOperations){\
\
this.recordedBBoxes=recordedBBoxes;\
\
}\
\
}\
\
}\
\
if(shouldRecordImages&&!error){\
\
this.imageCoordinates=internalRenderTask.imageCoordinates;\
\
}\
\
// Attempt to reduce memory usage during \*printing\*, by always running\
\
// cleanup immediately once rendering has finished.\
\
if(intentPrint){\
\
this.#pendingCleanup =true;\
\
}\
\
this.#tryCleanup();\
\
if(error){\
\
internalRenderTask.capability.reject(error);\
\
this.\_abortOperatorList({\
\
intentState,\
\
reason: errorinstanceofError ? error : newError(error),\
\
});\
\
}else{\
\
internalRenderTask.capability.resolve();\
\
}\
\
if(this.\_stats){\
\
this.\_stats.timeEnd("Rendering");\
\
this.\_stats.timeEnd("Overall");\
\
if(globalThis.Stats?.enabled){\
\
globalThis.Stats.add(this.pageNumber,this.\_stats);\
\
}\
\
}\
\
};\
\
constinternalRenderTask=newInternalRenderTask({\
\
callback: complete,\
\
// Only include the required properties, and \*not\* the entire object.\
\
params: {\
\
canvas,\
\
canvasContext,\
\
viewport,\
\
transform,\
\
background,\
\
recordOperations: shouldRecordOperations,\
\
recordImages: shouldRecordImages,\
\
partialFrames,\
\
recordForDebugger,\
\
},\
\
objs: this.objs,\
\
commonObjs: this.commonObjs,\
\
annotationCanvasMap,\
\
operatorList: intentState.operatorList,\
\
pageIndex: this.\_pageIndex,\
\
pageProxyId: this.\_id,\
\
canvasFactory: this.\_transport.canvasFactory,\
\
filterFactory: this.\_transport.filterFactory,\
\
useRequestAnimationFrame: !intentPrint,\
\
pdfBug: this.\_pdfBug,\
\
pageColors,\
\
operationsFilter,\
\
rendererWorker: this.\_transport.rendererWorker,\
\
enableWebGPU: this.\_transport.enableWebGPU,\
\
});\
\
(intentState.renderTasks\|\|=newSet()).add(internalRenderTask);\
\
constrenderTask=internalRenderTask.task;\
\
Promise.all(\[\
\
intentState.displayReadyCapability.promise,\
\
optionalContentConfigPromise,\
\
\])\
\
.then(async(\[transparency,optionalContentConfig\])=>{\
\
if(this.destroyed){\
\
complete();\
\
return;\
\
}\
\
this.\_stats?.time("Rendering");\
\
if(!(optionalContentConfig.renderingIntent&renderingIntent)){\
\
thrownewError(\
\
"Must use the same \`intent\`-argument when calling the \`PDFPageProxy.render\` "+\
\
"and \`PDFDocumentProxy.getOptionalContentConfig\` methods."\
\
);\
\
}\
\
awaitinternalRenderTask.initializeGraphics({\
\
transparency,\
\
optionalContentConfig,\
\
});\
\
internalRenderTask.operatorListChanged();\
\
})\
\
.catch(complete);\
\
returnrenderTask;\
\
}\
\
/\*\*\
\
\\* @param {GetOperatorListParameters} params - Page getOperatorList\
\
\\* parameters.\
\
\\* @returns {Promise<PDFOperatorList>} A promise resolved with an\
\
\\* {@link PDFOperatorList} object that represents the page's operator list.\
\
\*/\
\
getOperatorList({\
\
intent ="display",\
\
annotationMode =AnnotationMode.ENABLE,\
\
printAnnotationStorage =null,\
\
isEditing =false,\
\
}={}){\
\
if(typeofPDFJSDev!=="undefined"&&!PDFJSDev.test("GENERIC")){\
\
thrownewError("Not implemented: getOperatorList");\
\
}\
\
functionoperatorListChanged(){\
\
if(intentState.operatorList.lastChunk){\
\
intentState.opListReadCapability.resolve(intentState.operatorList);\
\
intentState.renderTasks.delete(opListTask);\
\
}\
\
}\
\
constintentArgs=this.\_transport.getRenderingIntent(\
\
intent,\
\
annotationMode,\
\
printAnnotationStorage,\
\
isEditing,\
\
/\\* isOpList = \*/true\
\
);\
\
constintentState=this.\_intentStates.getOrInsertComputed(\
\
intentArgs.cacheKey,\
\
makeObj\
\
);\
\
letopListTask;\
\
if(!intentState.opListReadCapability){\
\
opListTask=Object.create(null);\
\
opListTask.operatorListChanged=operatorListChanged;\
\
intentState.opListReadCapability=createPromiseCapability();\
\
(intentState.renderTasks\|\|=newSet()).add(opListTask);\
\
intentState.operatorList={\
\
fnArray: \[\],\
\
argsArray: \[\],\
\
lastChunk: false,\
\
separateAnnots: null,\
\
};\
\
this.\_stats?.time("Page Request");\
\
this.\_pumpOperatorList(intentArgs);\
\
}\
\
returnintentState.opListReadCapability.promise;\
\
}\
\
/\*\*\
\
\\* NOTE: All occurrences of whitespace will be replaced by\
\
\\* standard spaces (0x20).\
\
\\* @param {getTextContentParameters} params - getTextContent parameters.\
\
\\* @returns {ReadableStream} Stream for reading text content chunks.\
\
\*/\
\
streamTextContent({\
\
enableMarkedContent,\
\
enableNormalization,\
\
includeTextLayerFonts,\
\
}={}){\
\
returnthis.\_transport.messageHandler.sendWithStream("GetTextContent",{\
\
pageId: this.#pagesMapper.getPageId(this.\_pageIndex+1)-1,\
\
pageIndex: this.\_pageIndex,\
\
enableMarkedContent: enableMarkedContent!==false,\
\
enableNormalization: enableNormalization!==false,\
\
includeTextLayerFonts: includeTextLayerFonts===true,\
\
});\
\
}\
\
/\*\*\
\
\\* NOTE: All occurrences of whitespace will be replaced by\
\
\\* standard spaces (0x20).\
\
\\* @param {getTextContentParameters} params - getTextContent parameters.\
\
\\* @returns {Promise<TextContent>} A promise that is resolved with a\
\
\\* {@link TextContent} object that represents the page's text content.\
\
\*/\
\
asyncgetTextContent(params={}){\
\
if(this.\_transport.\_htmlForXfa){\
\
// TODO: We need to revisit this once the XFA foreground patch lands and\
\
// only do this for non-foreground XFA.\
\
returnthis.getXfa().then(xfa=>XfaText.textContent(xfa));\
\
}\
\
constreadableStream=this.streamTextContent(params);\
\
// Faster than \`for await\`.\
\
constreader=readableStream.getReader();\
\
consttextContent={\
\
items: \[\],\
\
styles: Object.create(null),\
\
lang: null,\
\
};\
\
while(true){\
\
const{ value, done }=awaitreader.read();\
\
if(done){\
\
break;\
\
}\
\
textContent.lang??=value.lang;\
\
Object.assign(textContent.styles,value.styles);\
\
for(constitemofvalue.items){\
\
textContent.items.push(item);\
\
}\
\
}\
\
returntextContent;\
\
}\
\
/\*\*\
\
\\* @returns {Promise<StructTreeNode>} A promise that is resolved with a\
\
\\* {@link StructTreeNode} object that represents the page's structure tree,\
\
\\* or \`null\` when no structure tree is present for the current page.\
\
\*/\
\
getStructTree(){\
\
returnthis.\_transport.getStructTree(this.\_pageIndex);\
\
}\
\
/\*\*\
\
\\* Destroys the page object.\
\
\\* @private\
\
\*/\
\
\_destroy(){\
\
this.destroyed=true;\
\
constwaitOn=\[\];\
\
for(constintentStateofthis.\_intentStates.values()){\
\
this.\_abortOperatorList({\
\
intentState,\
\
reason: newError("Page was destroyed."),\
\
force: true,\
\
});\
\
if(intentState.opListReadCapability){\
\
// Avoid errors below, since the renderTasks are just stubs.\
\
continue;\
\
}\
\
for(constinternalRenderTaskofintentState.renderTasks){\
\
waitOn.push(internalRenderTask.completed);\
\
internalRenderTask.cancel();\
\
}\
\
}\
\
this.objs.clear();\
\
this.\_transport.cleanupPage(this.\_id);\
\
this.#pendingCleanup =false;\
\
returnPromise.all(waitOn);\
\
}\
\
/\*\*\
\
\\* Cleans up resources allocated by the page.\
\
\\* @param {boolean} \[resetStats\] - Reset page stats, if enabled.\
\
\\* The default value is \`false\`.\
\
\\* @returns {boolean} Indicates if clean-up was successfully run.\
\
\*/\
\
cleanup(resetStats=false){\
\
this.#pendingCleanup =true;\
\
constsuccess=this.#tryCleanup();\
\
if(resetStats&&success){\
\
this.\_stats&&=newStatTimer();\
\
}\
\
returnsuccess;\
\
}\
\
/\*\*\
\
\\* Attempts to clean up if rendering is in a state where that's possible.\
\
\\* @returns {boolean} Indicates if clean-up was successfully run.\
\
\*/\
\
#tryCleanup(){\
\
if(!this.#pendingCleanup \|\|this.destroyed){\
\
returnfalse;\
\
}\
\
for(const{ renderTasks, operatorList }ofthis.\_intentStates.values()){\
\
if(renderTasks.size>0\|\|!operatorList.lastChunk){\
\
returnfalse;\
\
}\
\
}\
\
this.\_intentStates.clear();\
\
this.objs.clear();\
\
this.\_transport.cleanupPage(this.\_id);\
\
this.#pendingCleanup =false;\
\
returntrue;\
\
}\
\
/\*\*\
\
\\* @private\
\
\*/\
\
\_startRenderPage(transparency,cacheKey){\
\
constintentState=this.\_intentStates.get(cacheKey);\
\
if(!intentState){\
\
return;// Rendering was cancelled.\
\
}\
\
this.\_stats?.timeEnd("Page Request");\
\
// TODO Refactor RenderPageRequest to separate rendering\
\
// and operator list logic\
\
intentState.displayReadyCapability?.resolve(transparency);\
\
}\
\
/\*\*\
\
\\* @private\
\
\*/\
\
\_renderPageChunk(operatorListChunk,intentState){\
\
// Add the new chunk to the current operator list.\
\
for(leti=0,ii=operatorListChunk.length;i<ii;i++){\
\
intentState.operatorList.fnArray.push(operatorListChunk.fnArray\[i\]);\
\
intentState.operatorList.argsArray.push(operatorListChunk.argsArray\[i\]);\
\
}\
\
intentState.operatorList.lastChunk=operatorListChunk.lastChunk;\
\
intentState.operatorList.separateAnnots=operatorListChunk.separateAnnots;\
\
// Notify all the rendering tasks there are more operators to be consumed.\
\
for(constinternalRenderTaskofintentState.renderTasks){\
\
internalRenderTask.operatorListChanged();\
\
}\
\
if(operatorListChunk.lastChunk){\
\
this.#tryCleanup();\
\
}\
\
}\
\
/\*\*\
\
\\* @private\
\
\*/\
\
\_pumpOperatorList({\
\
renderingIntent,\
\
cacheKey,\
\
annotationStorageSerializable,\
\
modifiedIds,\
\
}){\
\
if(typeofPDFJSDev==="undefined"\|\|PDFJSDev.test("TESTING")){\
\
assert(\
\
Number.isInteger(renderingIntent)&&renderingIntent>0,\
\
'\_pumpOperatorList: Expected valid "renderingIntent" argument.'\
\
);\
\
}\
\
const{ map, transfer }=annotationStorageSerializable;\
\
constreadableStream=this.\_transport.messageHandler.sendWithStream(\
\
"GetOperatorList",\
\
{\
\
pageId: this.#pagesMapper.getPageId(this.\_pageIndex+1)-1,\
\
pageIndex: this.\_pageIndex,\
\
pageProxyId: this.\_id,\
\
intent: renderingIntent,\
\
cacheKey,\
\
annotationStorage: map,\
\
modifiedIds,\
\
},\
\
/\\* queueingStrategy = \*/undefined,\
\
transfer\
\
);\
\
constreader=readableStream.getReader();\
\
constintentState=this.\_intentStates.get(cacheKey);\
\
intentState.streamReader=reader;\
\
constpump=()=>{\
\
reader.read().then(\
\
({ value, done })=>{\
\
if(done){\
\
intentState.streamReader=null;\
\
return;\
\
}\
\
if(this.\_transport.destroyed){\
\
return;// Ignore any pending requests if the worker was terminated.\
\
}\
\
this.\_renderPageChunk(value,intentState);\
\
pump();\
\
},\
\
reason=>{\
\
intentState.streamReader=null;\
\
if(this.\_transport.destroyed){\
\
return;// Ignore any pending requests if the worker was terminated.\
\
}\
\
if(intentState.operatorList){\
\
// Mark operator list as complete.\
\
intentState.operatorList.lastChunk=true;\
\
for(constinternalRenderTaskofintentState.renderTasks){\
\
internalRenderTask.operatorListChanged();\
\
}\
\
this.#tryCleanup();\
\
}\
\
if(intentState.displayReadyCapability){\
\
intentState.displayReadyCapability.reject(reason);\
\
}elseif(intentState.opListReadCapability){\
\
intentState.opListReadCapability.reject(reason);\
\
}else{\
\
throwreason;\
\
}\
\
}\
\
);\
\
};\
\
pump();\
\
}\
\
/\*\*\
\
\\* @private\
\
\*/\
\
\_abortOperatorList({ intentState, reason, force =false}){\
\
if(typeofPDFJSDev==="undefined"\|\|PDFJSDev.test("TESTING")){\
\
assert(\
\
reasoninstanceofError,\
\
'\_abortOperatorList: Expected valid "reason" argument.'\
\
);\
\
}\
\
if(!intentState.streamReader){\
\
return;\
\
}\
\
// Ensure that a pending \`streamReader\` cancel timeout is always aborted.\
\
if(intentState.streamReaderCancelTimeout){\
\
clearTimeout(intentState.streamReaderCancelTimeout);\
\
intentState.streamReaderCancelTimeout=null;\
\
}\
\
if(!force){\
\
// Ensure that an Error occurring in \*only\* one \`InternalRenderTask\`, e.g.\
\
// multiple render() calls on the same canvas, won't break all rendering.\
\
if(intentState.renderTasks.size>0){\
\
return;\
\
}\
\
// Don't immediately abort parsing on the worker-thread when rendering is\
\
// cancelled, since that will unnecessarily delay re-rendering when (for\
\
// partially parsed pages) e.g. zooming/rotation occurs in the viewer.\
\
if(reasoninstanceofRenderingCancelledException){\
\
letdelay=RENDERING\_CANCELLED\_TIMEOUT;\
\
if(reason.extraDelay>0&&reason.extraDelay</\\* ms = \*/1000){\
\
// Above, we prevent the total delay from becoming arbitrarily large.\
\
delay+=reason.extraDelay;\
\
}\
\
intentState.streamReaderCancelTimeout=setTimeout(()=>{\
\
intentState.streamReaderCancelTimeout=null;\
\
this.\_abortOperatorList({ intentState, reason,force: true});\
\
},delay);\
\
return;\
\
}\
\
}\
\
intentState.streamReader\
\
.cancel(newAbortException(reason.message))\
\
.catch(noopFn);\
\
intentState.streamReader=null;\
\
if(this.\_transport.destroyed){\
\
return;// Ignore any pending requests if the worker was terminated.\
\
}\
\
// Remove the current \`intentState\`, since a cancelled \`getOperatorList\`\
\
// call on the worker-thread cannot be re-started...\
\
for(const\[curCacheKey,curIntentState\]ofthis.\_intentStates){\
\
if(curIntentState===intentState){\
\
this.\_intentStates.delete(curCacheKey);\
\
break;\
\
}\
\
}\
\
// ... and force clean-up to ensure that any old state is always removed.\
\
this.cleanup();\
\
}\
\
/\*\*\
\
\\* @type {StatTimer \| null} Returns page stats, if enabled; returns \`null\`\
\
\\* otherwise.\
\
\*/\
\
getstats(){\
\
returnthis.\_stats;\
\
}\
\
}\
\
/\*\*\
\
\\* @typedef {object} PDFWorkerParameters\
\
\\* @property {string} \[name\] - The name of the worker.\
\
\\* @property {Worker} \[port\] - The \`workerPort\` object.\
\
\\* @property {number} \[verbosity\] - Controls the logging level;\
\
\\* the constants from {@link VerbosityLevel} should be used.\
\
\*/\
\
/\*\*\
\
\\* PDF.js web worker abstraction that controls the instantiation of PDF\
\
\\* documents. Message handlers are used to pass information from the main\
\
\\* thread to the worker thread and vice versa. If the creation of a web\
\
\\* worker is not possible, a "fake" worker will be used instead.\
\
\\* @param {PDFWorkerParameters} params - The worker initialization parameters.\
\
\*/\
\
classPDFWorker{\
\
#capability =createPromiseCapability();\
\
#messageHandler =null;\
\
#port =null;\
\
#webWorker =null;\
\
static #fakeWorkerId =0;\
\
static #isWorkerDisabled =false;\
\
static #workerPorts =newWeakMap();\
\
static{\
\
if(typeofPDFJSDev==="undefined"\|\|PDFJSDev.test("GENERIC")){\
\
if(isNodeJS){\
\
// Workers aren't supported in Node.js, force-disabling them there.\
\
this.#isWorkerDisabled =true;\
\
GlobalWorkerOptions.workerSrc\|\|=PDFJSDev.test("LIB")\
\
? "../pdf.worker.js"\
\
: "./pdf.worker.mjs";\
\
}\
\
}\
\
if(typeofPDFJSDev==="undefined"\|\|PDFJSDev.test("TESTING")){\
\
this.\_resetGlobalState=()=>{\
\
this.#isWorkerDisabled =false;\
\
deleteglobalThis.pdfjsWorker;\
\
};\
\
}\
\
}\
\
constructor({\
\
name =null,\
\
port =null,\
\
verbosity =getVerbosityLevel(),\
\
}={}){\
\
this.name=name;\
\
this.destroyed=false;\
\
this.verbosity=verbosity;\
\
if(port){\
\
if(PDFWorker.#workerPorts.has(port)){\
\
thrownewError("Cannot use more than one PDFWorker per port.");\
\
}\
\
PDFWorker.#workerPorts.set(port,this);\
\
this.#initializeFromPort(port);\
\
}else{\
\
this.#initialize();\
\
}\
\
if(typeofPDFJSDev==="undefined"\|\|PDFJSDev.test("TESTING")){\
\
// For testing purposes.\
\
Object.defineProperty(this,"\_webWorker",{\
\
get(){\
\
returnthis.#webWorker;\
\
},\
\
});\
\
}\
\
}\
\
/\*\*\
\
\\* Promise for worker initialization completion.\
\
\\* @type {Promise<void>}\
\
\*/\
\
getpromise(){\
\
returnthis.#capability.promise;\
\
}\
\
#resolve(){\
\
this.#capability.resolve();\
\
// Send global setting, e.g. verbosity level.\
\
this.#messageHandler.send("configure",{\
\
verbosity: this.verbosity,\
\
});\
\
}\
\
/\*\*\
\
\\* The current \`workerPort\`, when it exists.\
\
\\* @type {Worker}\
\
\*/\
\
getport(){\
\
returnthis.#port;\
\
}\
\
/\*\*\
\
\\* The current MessageHandler-instance.\
\
\\* @type {MessageHandler}\
\
\*/\
\
getmessageHandler(){\
\
returnthis.#messageHandler;\
\
}\
\
#initializeFromPort(port){\
\
this.#port =port;\
\
this.#messageHandler =newMessageHandler("main","worker",port);\
\
// Ignoring "ready" event -- MessageHandler should already be initialized\
\
// and ready to accept messages.\
\
this.#messageHandler.on("ready",noopFn);\
\
this.#resolve();\
\
}\
\
#initialize(){\
\
// If worker support isn't disabled explicit and the browser has worker\
\
// support, create a new web worker and test if it/the browser fulfills\
\
// all requirements to run parts of pdf.js in a web worker.\
\
// Right now, the requirement is, that an Uint8Array is still an\
\
// Uint8Array as it arrives on the worker.\
\
if(\
\
PDFWorker.#isWorkerDisabled \|\|\
\
PDFWorker.#mainThreadWorkerMessageHandler\
\
){\
\
this.#setupFakeWorker();\
\
return;\
\
}\
\
const{ workerSrc }=PDFWorker;\
\
try{\
\
constworker=newWorker(getWorkerSrc(workerSrc),{type: "module"});\
\
constmessageHandler=newMessageHandler("main","worker",worker);\
\
constterminateEarly=()=>{\
\
ac.abort();\
\
messageHandler.destroy();\
\
worker.terminate();\
\
if(this.destroyed){\
\
this.#capability.reject(newError("Worker was destroyed"));\
\
}else{\
\
// Fall back to fake worker if the termination is caused by an\
\
// error (e.g. NetworkError / SecurityError).\
\
this.#setupFakeWorker();\
\
}\
\
};\
\
constac=newAbortController();\
\
worker.addEventListener(\
\
"error",\
\
()=>{\
\
if(!this.#webWorker){\
\
// Worker failed to initialize due to an error. Clean up and fall\
\
// back to the fake worker.\
\
terminateEarly();\
\
}\
\
},\
\
{signal: ac.signal}\
\
);\
\
messageHandler.on("ready",data=>{\
\
ac.abort();\
\
if(this.destroyed\|\|!(datainstanceofUint8Array)){\
\
terminateEarly();\
\
return;\
\
}\
\
this.#messageHandler =messageHandler;\
\
this.#port =worker;\
\
this.#webWorker =worker;\
\
this.#resolve();\
\
});\
\
}catch{\
\
info("The worker has been disabled.");\
\
this.#setupFakeWorker();\
\
}\
\
}\
\
#setupFakeWorker(){\
\
if(!PDFWorker.#isWorkerDisabled){\
\
warn("Setting up fake worker.");\
\
PDFWorker.#isWorkerDisabled =true;\
\
}\
\
PDFWorker.\_setupFakeWorkerGlobal\
\
.then(WorkerMessageHandler=>{\
\
if(this.destroyed){\
\
this.#capability.reject(newError("Worker was destroyed"));\
\
return;\
\
}\
\
constport=newLoopbackPort();\
\
this.#port =port;\
\
// All fake workers use the same port, making id unique.\
\
constid=\`fake${PDFWorker.#fakeWorkerId++}\`;\
\
// If the main thread is our worker, setup the handling for the\
\
// messages -- the main thread sends to it self.\
\
constworkerHandler=newMessageHandler(id+"\_worker",id,port);\
\
WorkerMessageHandler.setup(workerHandler,port);\
\
this.#messageHandler =newMessageHandler(id,id+"\_worker",port);\
\
this.#resolve();\
\
})\
\
.catch(reason=>{\
\
this.#capability.reject(\
\
newError(\`Setting up fake worker failed: "${reason.message}".\`)\
\
);\
\
});\
\
}\
\
/\*\*\
\
\\* Destroys the worker instance.\
\
\*/\
\
destroy(){\
\
this.destroyed=true;\
\
// We need to terminate only web worker created resource.\
\
this.#webWorker?.terminate();\
\
this.#webWorker =null;\
\
PDFWorker.#workerPorts.delete(this.#port);\
\
this.#port =null;\
\
this.#messageHandler?.destroy();\
\
this.#messageHandler =null;\
\
}\
\
/\*\*\
\
\\* @param {PDFWorkerParameters} params - The worker initialization parameters.\
\
\\* @returns {PDFWorker}\
\
\*/\
\
staticcreate(params){\
\
constcachedPort=this.#workerPorts.get(params?.port);\
\
if(cachedPort){\
\
if(cachedPort.\_pendingDestroy){\
\
thrownewError(\
\
"PDFWorker.create - the worker is being destroyed.\\n"+\
\
"Please remember to await \`PDFDocumentLoadingTask.destroy()\`-calls."\
\
);\
\
}\
\
returncachedPort;\
\
}\
\
returnnewPDFWorker(params);\
\
}\
\
/\*\*\
\
\\* The current \`workerSrc\`, when it exists.\
\
\\* @type {string}\
\
\*/\
\
staticgetworkerSrc(){\
\
if(GlobalWorkerOptions.workerSrc){\
\
returnGlobalWorkerOptions.workerSrc;\
\
}\
\
thrownewError('No "GlobalWorkerOptions.workerSrc" specified.');\
\
}\
\
staticget #mainThreadWorkerMessageHandler(){\
\
try{\
\
returnglobalThis.pdfjsWorker?.WorkerMessageHandler\|\|null;\
\
}catch{\
\
returnnull;\
\
}\
\
}\
\
// Loads worker code into the main-thread.\
\
staticget\_setupFakeWorkerGlobal(){\
\
constloader=async()=>{\
\
if(this.#mainThreadWorkerMessageHandler){\
\
// The worker was already loaded using e.g. a \`<script>\` tag.\
\
returnthis.#mainThreadWorkerMessageHandler;\
\
}\
\
constworker=\
\
typeofPDFJSDev==="undefined"\
\
? awaitimport("pdfjs/pdf.worker.js")\
\
: await\_\_raw\_import\_\_(this.workerSrc);\
\
returnworker.WorkerMessageHandler;\
\
};\
\
returnshadow(this,"\_setupFakeWorkerGlobal",loader());\
\
}\
\
}\
\
/\*\*\
\
\\* For internal use only.\
\
\\* @ignore\
\
\*/\
\
classWorkerTransport{\
\
downloadInfoCapability=createPromiseCapability();\
\
#fullReader =null;\
\
#methodPromises =newMap();\
\
#networkStream =null;\
\
// Keyed by the stable \`PDFPageProxy.\_id\`.\
\
#pageCache =newMap();\
\
// Keyed by \`pageIndex\`.\
\
#pagePromises =newMap();\
\
#pageRefCache =newMap();\
\
#passwordCapability =null;\
\
#printToPDFCallbacks =newMap();\
\
#printToPDFId =0;\
\
constructor(\
\
messageHandler,\
\
loadingTask,\
\
networkStream,\
\
params,\
\
factory,\
\
pagesMapper\
\
){\
\
this.messageHandler=messageHandler;\
\
this.loadingTask=loadingTask;\
\
this.#networkStream =networkStream;\
\
this.commonObjs=newPDFObjects();\
\
this.fontLoader=newFontLoader({\
\
ownerDocument: params.ownerDocument,\
\
styleElement: params.styleElement,\
\
});\
\
this.rendererWorker=params.rendererWorker;\
\
this.enableWebGPU=params.enableWebGPU;\
\
this.loadingParams=params.loadingParams;\
\
this.\_params=params;\
\
this.canvasFactory=factory.canvasFactory;\
\
this.filterFactory=factory.filterFactory;\
\
if(typeofPDFJSDev==="undefined"\|\|!PDFJSDev.test("MOZCENTRAL")){\
\
this.binaryDataFactory=factory.binaryDataFactory;\
\
}\
\
this.pagesMapper=pagesMapper;\
\
this.destroyed=false;\
\
this.destroyCapability=null;\
\
this.setupMessageHandler();\
\
if(\
\
typeofPDFJSDev==="undefined"\|\|\
\
PDFJSDev.test("TESTING \|\| INTERNAL\_VIEWER")\
\
){\
\
// For the PDF debugger.\
\
Object.defineProperty(this,"getRawData",{\
\
value: data=>this.messageHandler.sendWithPromise("GetRawData",data),\
\
});\
\
}\
\
if(typeofPDFJSDev==="undefined"\|\|PDFJSDev.test("TESTING")){\
\
// For testing purposes.\
\
Object.defineProperty(this,"getNetworkStreamName",{\
\
value: ()=>networkStream?.constructor?.name\|\|null,\
\
});\
\
Object.defineProperty(this,"getXFADatasets",{\
\
value: ()=>\
\
this.messageHandler.sendWithPromise("GetXFADatasets",null),\
\
});\
\
Object.defineProperty(this,"getXRefPrevValue",{\
\
value: ()=>\
\
this.messageHandler.sendWithPromise("GetXRefPrevValue",null),\
\
});\
\
Object.defineProperty(this,"getStartXRefPos",{\
\
value: ()=>\
\
this.messageHandler.sendWithPromise("GetStartXRefPos",null),\
\
});\
\
Object.defineProperty(this,"getAnnotArray",{\
\
value: pageIndex=>\
\
this.messageHandler.sendWithPromise("GetAnnotArray",{ pageIndex }),\
\
});\
\
}\
\
}\
\
updatePage(page){\
\
this.#pageCache.set(page.\_id,page);\
\
this.#pagePromises.set(page.\_pageIndex,Promise.resolve(page));\
\
}\
\
#cacheSimpleMethod(name,data=null){\
\
returnthis.#methodPromises.getOrInsertComputed(name,()=>\
\
this.messageHandler.sendWithPromise(name,data)\
\
);\
\
}\
\
#onProgress({ loaded, total }){\
\
this.loadingTask.onProgress?.({\
\
loaded,\
\
total,\
\
percent: total\
\
? MathClamp(Math.round((loaded/total)\*100),0,100)\
\
: NaN,\
\
});\
\
}\
\
getannotationStorage(){\
\
returnshadow(this,"annotationStorage",newAnnotationStorage());\
\
}\
\
#getFlattenIntent(intent){\
\
if(intent!=="display"&&intent!=="print"){\
\
warn(\`Invalid flattening intent: ${intent}, using "print".\`);\
\
}\
\
returnintent==="display"\
\
? RenderingIntentFlag.DISPLAY\
\
: RenderingIntentFlag.PRINT;\
\
}\
\
getRenderingIntent(\
\
intent,\
\
annotationMode=AnnotationMode.ENABLE,\
\
printAnnotationStorage=null,\
\
isEditing=false,\
\
isOpList=false\
\
){\
\
letrenderingIntent=RenderingIntentFlag.DISPLAY;// Default value.\
\
letannotationStorageSerializable=SerializableEmpty;\
\
switch(intent){\
\
case"any":\
\
renderingIntent=RenderingIntentFlag.ANY;\
\
break;\
\
case"display":\
\
break;\
\
case"print":\
\
renderingIntent=RenderingIntentFlag.PRINT;\
\
break;\
\
default:\
\
warn(\`getRenderingIntent - invalid intent: ${intent}\`);\
\
}\
\
constannotationStorage=\
\
renderingIntent&RenderingIntentFlag.PRINT&&\
\
printAnnotationStorageinstanceofPrintAnnotationStorage\
\
? printAnnotationStorage\
\
: this.annotationStorage;\
\
switch(annotationMode){\
\
caseAnnotationMode.DISABLE:\
\
renderingIntent+=RenderingIntentFlag.ANNOTATIONS\_DISABLE;\
\
break;\
\
caseAnnotationMode.ENABLE:\
\
break;\
\
caseAnnotationMode.ENABLE\_FORMS:\
\
renderingIntent+=RenderingIntentFlag.ANNOTATIONS\_FORMS;\
\
break;\
\
caseAnnotationMode.ENABLE\_STORAGE:\
\
renderingIntent+=RenderingIntentFlag.ANNOTATIONS\_STORAGE;\
\
annotationStorageSerializable=annotationStorage.serializable;\
\
break;\
\
default:\
\
warn(\`getRenderingIntent - invalid annotationMode: ${annotationMode}\`);\
\
}\
\
if(isEditing){\
\
renderingIntent+=RenderingIntentFlag.IS\_EDITING;\
\
}\
\
if(isOpList){\
\
renderingIntent+=RenderingIntentFlag.OPLIST;\
\
}\
\
const{ids: modifiedIds,hash: modifiedIdsHash}=\
\
annotationStorage.modifiedIds;\
\
constcacheKeyBuf=\[\
\
renderingIntent,\
\
annotationStorageSerializable.hash,\
\
modifiedIdsHash,\
\
\];\
\
return{\
\
renderingIntent,\
\
cacheKey: cacheKeyBuf.join("\_"),\
\
annotationStorageSerializable,\
\
modifiedIds,\
\
};\
\
}\
\
destroy(){\
\
if(this.destroyCapability){\
\
returnthis.destroyCapability.promise;\
\
}\
\
this.destroyed=true;\
\
this.destroyCapability=createPromiseCapability();\
\
this.#passwordCapability?.reject(\
\
newError("Worker was destroyed during onPassword callback")\
\
);\
\
constwaitOn=\[\];\
\
// We need to wait for all renderings to be completed, e.g.\
\
// timeout/rAF can take a long time.\
\
for(constpageofthis.#pageCache.values()){\
\
waitOn.push(page.\_destroy());\
\
}\
\
this.#pageCache.clear();\
\
this.#pagePromises.clear();\
\
this.#pageRefCache.clear();\
\
// Allow \`AnnotationStorage\`-related clean-up when destroying the document.\
\
if(Object.hasOwn(this,"annotationStorage")){\
\
this.annotationStorage.resetModified();\
\
}\
\
// We also need to wait for the worker to finish its long running tasks.\
\
constterminated=this.messageHandler.sendWithPromise("Terminate",null);\
\
waitOn.push(terminated);\
\
Promise.all(waitOn).then(()=>{\
\
this.commonObjs.clear();\
\
this.fontLoader.clear();\
\
this.#methodPromises.clear();\
\
this.filterFactory.destroy();\
\
TextLayer.cleanup();\
\
this.#networkStream?.cancelAllRequests(\
\
newAbortException("Worker was terminated.")\
\
);\
\
this.messageHandler?.destroy();\
\
this.messageHandler=null;\
\
this.rendererWorker=null;\
\
this.destroyCapability.resolve();\
\
},this.destroyCapability.reject);\
\
returnthis.destroyCapability.promise;\
\
}\
\
setupMessageHandler(){\
\
const{ messageHandler, loadingTask }=this;\
\
messageHandler.on("GetReader",(data,sink)=>{\
\
assert(\
\
this.#networkStream,\
\
"GetReader - no \`BasePDFStream\` instance available."\
\
);\
\
this.#fullReader =this.#networkStream.getFullReader();\
\
// If stream or range turn out to be disabled, once \`headersReady\` is\
\
// resolved, this is our only way to report loading progress.\
\
this.#fullReader.onProgress=evt=>this.#onProgress(evt);\
\
sink.onPull=()=>{\
\
this.#fullReader\
\
.read()\
\
.then(function({ value, done }){\
\
if(done){\
\
sink.close();\
\
return;\
\
}\
\
assert(\
\
valueinstanceofArrayBuffer,\
\
"GetReader - expected an ArrayBuffer."\
\
);\
\
// Enqueue data chunk into sink, and transfer it\
\
// to other side as \`Transferable\` object.\
\
sink.enqueue(newUint8Array(value),1,\[value\]);\
\
})\
\
.catch(reason=>{\
\
sink.error(reason);\
\
});\
\
};\
\
sink.onCancel=reason=>{\
\
this.#fullReader.cancel(reason);\
\
sink.ready.catch(readyReason=>{\
\
if(this.destroyed){\
\
return;// Ignore any pending requests if the worker was terminated.\
\
}\
\
throwreadyReason;\
\
});\
\
};\
\
});\
\
messageHandler.on("ReaderHeadersReady",asyncdata=>{\
\
awaitthis.#fullReader.headersReady;\
\
const{ isStreamingSupported, isRangeSupported, contentLength }=\
\
this.#fullReader;\
\
if(isStreamingSupported&&isRangeSupported){\
\
this.#fullReader.onProgress=null;// See comment in "GetReader" above.\
\
}\
\
return{ isStreamingSupported, isRangeSupported, contentLength };\
\
});\
\
messageHandler.on("GetRangeReader",(data,sink)=>{\
\
assert(\
\
this.#networkStream,\
\
"GetRangeReader - no \`BasePDFStream\` instance available."\
\
);\
\
constrangeReader=this.#networkStream.getRangeReader(\
\
data.begin,\
\
data.end\
\
);\
\
// When streaming is enabled, it's possible that the data requested here\
\
// has already been fetched via the \`#fullReader\` implementation.\
\
// However, given that the PDF data is loaded asynchronously on the\
\
// main-thread and then sent via \`postMessage\` to the worker-thread,\
\
// it may not have been available during parsing (hence the attempt to\
\
// use range requests here).\
\
//\
\
// To avoid wasting time and resources here, we'll thus \*not\* dispatch\
\
// range requests if the data was already loaded but has not been sent to\
\
// the worker-thread yet (which will happen via the \`#fullReader\`).\
\
if(!rangeReader){\
\
sink.close();\
\
return;\
\
}\
\
sink.onPull=()=>{\
\
rangeReader\
\
.read()\
\
.then(function({ value, done }){\
\
if(done){\
\
sink.close();\
\
return;\
\
}\
\
assert(\
\
valueinstanceofArrayBuffer,\
\
"GetRangeReader - expected an ArrayBuffer."\
\
);\
\
sink.enqueue(newUint8Array(value),1,\[value\]);\
\
})\
\
.catch(reason=>{\
\
sink.error(reason);\
\
});\
\
};\
\
sink.onCancel=reason=>{\
\
rangeReader.cancel(reason);\
\
sink.ready.catch(readyReason=>{\
\
if(this.destroyed){\
\
return;// Ignore any pending requests if the worker was terminated.\
\
}\
\
throwreadyReason;\
\
});\
\
};\
\
});\
\
messageHandler.on("GetDoc",({ pdfInfo })=>{\
\
this.pagesMapper.pagesNumber=pdfInfo.numPages;\
\
this.\_numPages=pdfInfo.numPages;\
\
this.\_htmlForXfa=pdfInfo.htmlForXfa;\
\
deletepdfInfo.htmlForXfa;\
\
loadingTask.\_capability.resolve(newPDFDocumentProxy(pdfInfo,this));\
\
});\
\
messageHandler.on("DocException",ex=>{\
\
loadingTask.\_capability.reject(wrapReason(ex));\
\
});\
\
messageHandler.on("PasswordRequest",ex=>{\
\
this.#passwordCapability =createPromiseCapability();\
\
try{\
\
if(!loadingTask.onPassword){\
\
throwwrapReason(ex);\
\
}\
\
constupdatePassword=password=>{\
\
if(passwordinstanceofError){\
\
this.#passwordCapability.reject(password);\
\
}else{\
\
this.#passwordCapability.resolve({ password });\
\
}\
\
};\
\
loadingTask.onPassword(updatePassword,ex.code);\
\
}catch(err){\
\
this.#passwordCapability.reject(err);\
\
}\
\
returnthis.#passwordCapability.promise;\
\
});\
\
messageHandler.on("DataLoaded",data=>{\
\
// For consistency: Ensure that progress is always reported when the\
\
// entire PDF file has been loaded, regardless of how it was fetched.\
\
this.#onProgress({loaded: data.length,total: data.length});\
\
this.downloadInfoCapability.resolve(data);\
\
});\
\
messageHandler.on("StartRenderPage",data=>{\
\
if(this.destroyed){\
\
return;// Ignore any pending requests if the worker was terminated.\
\
}\
\
constpage=this.#pageCache.get(data.pageProxyId);\
\
page.\_startRenderPage(data.transparency,data.cacheKey);\
\
});\
\
messageHandler.on(\
\
"LoadSystemFont",\
\
data=>!this.destroyed&&this.fontLoader.hasSystemFontGlyphs(data)\
\
);\
\
constobjectHandler=newObjectHandler({\
\
messageHandler,\
\
commonObjs: this.commonObjs,\
\
fontLoader: this.fontLoader,\
\
pageCache: this.#pageCache,\
\
pdfBug: this.\_params.pdfBug,\
\
});\
\
// TODO: Connect the core and renderer workers directly.\
\
this.rendererWorker?.promise.then(()=>{\
\
this.rendererWorker?.messageHandler?.on("FontFallback",data=>\
\
this.destroyed\
\
? null\
\
: messageHandler.sendWithPromise("FontFallback",data)\
\
);\
\
},noopFn);// Rendering handles startup failure.\
\
messageHandler.on("commonobj",(\[id,type,exportedData\])=>{\
\
if(this.destroyed){\
\
returnnull;// Ignore any pending requests if the worker was terminated.\
\
}\
\
const{ rendererWorker }=this;\
\
if(\
\
(typeofPDFJSDev==="undefined"\|\|!PDFJSDev.test("MOZCENTRAL"))&&\
\
type==="CopyLocalImage"\
\
){\
\
if(this.commonObjs.has(id)){\
\
returnnull;\
\
}\
\
constdataLen=objectHandler.resolveCommonObject(\
\
id,\
\
type,\
\
exportedData\
\
);\
\
if(dataLen){\
\
rendererWorker?.sendCommonObj(id,"Image",this.commonObjs.get(id));\
\
}\
\
returndataLen;\
\
}\
\
rendererWorker?.sendCommonObj(id,type,exportedData);\
\
if(!this.commonObjs.has(id)){\
\
objectHandler.resolveCommonObject(id,type,exportedData);\
\
}\
\
returnnull;\
\
});\
\
messageHandler.on("obj",(\[id,pageProxyId,type,imageData\])=>{\
\
if(this.destroyed){\
\
// Ignore any pending requests if the worker was terminated.\
\
return;\
\
}\
\
if(objectHandler.resolveObject(id,pageProxyId,type,imageData)){\
\
this.rendererWorker?.sendObj(id,pageProxyId,type,imageData);\
\
}\
\
});\
\
messageHandler.on("DocProgress",data=>{\
\
if(this.destroyed){\
\
return;// Ignore any pending requests if the worker was terminated.\
\
}\
\
this.#onProgress(data);\
\
});\
\
if(typeofPDFJSDev==="undefined"\|\|!PDFJSDev.test("MOZCENTRAL")){\
\
messageHandler.on("FetchBinaryData",asyncdata=>{\
\
if(this.destroyed){\
\
thrownewError("Worker was destroyed.");\
\
}\
\
if(!this.binaryDataFactory){\
\
thrownewError(\
\
"\`BinaryDataFactory\` not initialized, see the \`useWorkerFetch\` parameter."\
\
);\
\
}\
\
returnthis.binaryDataFactory.fetch(data);\
\
});\
\
}\
\
if(\
\
typeofPDFJSDev==="undefined"\|\|\
\
PDFJSDev.test("TESTING \|\| MOZCENTRAL")\
\
){\
\
messageHandler.on(\
\
"PrintToPDF",\
\
({ id, entries })=>\
\
this.#printToPDFCallbacks.get(id)?.(entries)??null\
\
);\
\
}\
\
}\
\
getData(){\
\
returnthis.messageHandler.sendWithPromise("GetData",null);\
\
}\
\
#sendSaveRequest(action,data,transfer,printToPDF){\
\
if(\
\
(typeofPDFJSDev==="undefined"\|\|\
\
PDFJSDev.test("TESTING \|\| MOZCENTRAL"))&&\
\
printToPDF&&\
\
data.annotationStorage\
\
){\
\
data.printToPDFId=++this.#printToPDFId;\
\
this.#printToPDFCallbacks.set(data.printToPDFId,printToPDF);\
\
}\
\
returnthis.messageHandler\
\
.sendWithPromise(action,data,transfer)\
\
.finally(()=>{\
\
this.#printToPDFCallbacks.delete(data.printToPDFId);\
\
this.annotationStorage.resetModified();\
\
});\
\
}\
\
saveDocument({ printToPDF =null, flatten =false, intent ="print"}={}){\
\
if(this.annotationStorage.size<=0&&!flatten){\
\
warn(\
\
"saveDocument called while \`annotationStorage\` is empty, "+\
\
"please use the getData-method instead."\
\
);\
\
}\
\
const{ map, transfer }=this.annotationStorage.serializable;\
\
returnthis.#sendSaveRequest(\
\
"SaveDocument",\
\
{\
\
isPureXfa: !!this.\_htmlForXfa,\
\
numPages: this.\_numPages,\
\
annotationStorage: map,\
\
filename: this.#fullReader?.filename??null,\
\
flatten,\
\
intent: this.#getFlattenIntent(intent),\
\
},\
\
transfer,\
\
printToPDF\
\
);\
\
}\
\
extractPages(\
\
pageInfos,\
\
copyLevels=null,\
\
{ printToPDF =null, flatten =false, intent ="print"}={}\
\
){\
\
constparams={\
\
pageInfos,\
\
flatten,\
\
intent: this.#getFlattenIntent(intent),\
\
};\
\
lettransfer;\
\
constImageBitmapCtor=globalThis.ImageBitmap;\
\
if(typeofImageBitmapCtor==="function"){\
\
constinfos=Array.isArray(pageInfos) ? pageInfos : \[pageInfos\];\
\
for(constpageInfoofinfos){\
\
if(pageInfo?.imageinstanceofImageBitmapCtor){\
\
(transfer\|\|=\[\]).push(pageInfo.image);\
\
}\
\
}\
\
}\
\
if(this.annotationStorage.size>0){\
\
constserialized=this.annotationStorage.serializable;\
\
let{ map }=serialized;\
\
if(serialized.transfer?.length){\
\
if(transfer){\
\
transfer.push(...serialized.transfer);\
\
}else{\
\
transfer=serialized.transfer;\
\
}\
\
}\
\
// Annotation pageIndex tracks the editor's current viewer position; the\
\
// worker keys lookups by source index. Remap UI -> source via pagesMapper\
\
// so reorganized pages still receive their annotations after extraction.\
\
// Multiple viewer pages can share a source page. The copy level routes\
\
// each editor annotation to the corresponding extracted copy.\
\
constmapping=this.pagesMapper.getMapping();\
\
if(mapping){\
\
constremapped=newMap();\
\
for(const\[k,v\]ofmap){\
\
if(\
\
v?.pageIndex!==undefined&&\
\
v.pageIndex>=0&&\
\
v.pageIndex<mapping.length\
\
){\
\
// copyLevels uses -1 for non-extracted pages. Keep their entries\
\
// because an extracted stamp may share their bitmapId; the worker\
\
// uses the negative level to skip the annotation itself.\
\
constcopyLevel=copyLevels?.\[v.pageIndex\]??0;\
\
constsourceIdx=mapping\[v.pageIndex\]-1;\
\
if(sourceIdx!==v.pageIndex\|\|copyLevel!==0){\
\
remapped.set(k,{ ...v,pageIndex: sourceIdx, copyLevel });\
\
continue;\
\
}\
\
}\
\
remapped.set(k,v);\
\
}\
\
map=remapped;\
\
}\
\
params.annotationStorage=map;\
\
}\
\
returnthis.#sendSaveRequest("ExtractPages",params,transfer,printToPDF);\
\
}\
\
getPage(pageNumber){\
\
if(\
\
!Number.isInteger(pageNumber)\|\|\
\
pageNumber<=0\|\|\
\
pageNumber>this.pagesMapper.pagesNumber\
\
){\
\
returnPromise.reject(newError("Invalid page request."));\
\
}\
\
constpageIndex=pageNumber-1;\
\
constnewPageIndex=this.pagesMapper.getPageId(pageNumber)-1;\
\
constcachedPromise=this.#pagePromises.get(pageIndex);\
\
if(cachedPromise){\
\
returncachedPromise;\
\
}\
\
constpromise=this.messageHandler\
\
.sendWithPromise("GetPage",{\
\
pageIndex: newPageIndex,\
\
})\
\
.then(pageInfo=>{\
\
if(this.destroyed){\
\
thrownewError("Transport destroyed");\
\
}\
\
if(pageInfo.refStr){\
\
this.#pageRefCache.set(pageInfo.refStr,newPageIndex);\
\
}\
\
constpage=newPDFPageProxy(\
\
pageIndex,\
\
pageInfo,\
\
this,\
\
this.pagesMapper,\
\
this.\_params.pdfBug\
\
);\
\
this.#pageCache.set(page.\_id,page);\
\
returnpage;\
\
});\
\
this.#pagePromises.set(pageIndex,promise);\
\
returnpromise;\
\
}\
\
asyncgetPageIndex(ref){\
\
if(!isRefProxy(ref)){\
\
thrownewError("Invalid pageIndex request.");\
\
}\
\
constindex=awaitthis.messageHandler.sendWithPromise("GetPageIndex",{\
\
num: ref.num,\
\
gen: ref.gen,\
\
});\
\
constpageNumber=this.pagesMapper.getPageNumber(index+1);\
\
if(pageNumber===0){\
\
thrownewError("GetPageIndex: page has been removed.");\
\
}\
\
returnpageNumber-1;\
\
}\
\
getAnnotations(pageIndex,intent){\
\
returnthis.messageHandler.sendWithPromise("GetAnnotations",{\
\
pageIndex: this.pagesMapper.getPageId(pageIndex+1)-1,\
\
intent,\
\
});\
\
}\
\
getFieldObjects(){\
\
returnthis.#cacheSimpleMethod("GetFieldObjects");\
\
}\
\
getSignatures(){\
\
returnthis.#cacheSimpleMethod("GetSignatures");\
\
}\
\
getSignatureData(id){\
\
// Not cached: bytes should be one-shot. Holding them in the\
\
// \`#methodPromises\` map would keep them alive for the document's\
\
// lifetime, which defeats the metadata/data split.\
\
returnthis.messageHandler.sendWithPromise("GetSignatureData",id);\
\
}\
\
hasJSActions(){\
\
returnthis.#cacheSimpleMethod("HasJSActions");\
\
}\
\
getCalculationOrderIds(){\
\
returnthis.messageHandler.sendWithPromise("GetCalculationOrderIds",null);\
\
}\
\
getDestinations(){\
\
returnthis.messageHandler.sendWithPromise("GetDestinations",null);\
\
}\
\
getDestination(id){\
\
returntypeofid!=="string"\
\
? Promise.reject(newError("Invalid destination request."))\
\
: this.messageHandler.sendWithPromise("GetDestination",{ id });\
\
}\
\
getPageLabels(){\
\
returnthis.messageHandler.sendWithPromise("GetPageLabels",null);\
\
}\
\
getPageLayout(){\
\
returnthis.messageHandler.sendWithPromise("GetPageLayout",null);\
\
}\
\
getPageMode(){\
\
returnthis.messageHandler.sendWithPromise("GetPageMode",null);\
\
}\
\
getViewerPreferences(){\
\
returnthis.messageHandler.sendWithPromise("GetViewerPreferences",null);\
\
}\
\
getOpenAction(){\
\
returnthis.messageHandler.sendWithPromise("GetOpenAction",null);\
\
}\
\
/\*\*\
\
\\* @returns {Promise<Map<string, CatalogAttachment> \| null>}\
\
\\* Promise that is resolved with a lookup table for mapping named\
\
\\* attachments to their content.\
\
\*/\
\
getAttachments(){\
\
returnthis.messageHandler.sendWithPromise("GetAttachments",null);\
\
}\
\
/\*\*\
\
\\* @param {string} id\
\
\\* Unique attachment identifier (required).\
\
\\* @returns {Promise<CatalogAttachmentContent>}\
\
\\* Promise that resolves to attachment content.\
\
\*/\
\
getAttachmentContent(id){\
\
returnthis.messageHandler.sendWithPromise("GetAttachmentContent",id);\
\
}\
\
getAnnotationsByType(types,pageIndexesToSkip){\
\
returnthis.messageHandler.sendWithPromise("GetAnnotationsByType",{\
\
types,\
\
pageIndexesToSkip,\
\
});\
\
}\
\
getDocJSActions(){\
\
returnthis.#cacheSimpleMethod("GetDocJSActions");\
\
}\
\
getPageJSActions(pageIndex){\
\
returnthis.messageHandler.sendWithPromise("GetPageJSActions",{\
\
pageIndex: this.pagesMapper.getPageId(pageIndex+1)-1,\
\
});\
\
}\
\
getStructTree(pageIndex){\
\
returnthis.messageHandler.sendWithPromise("GetStructTree",{\
\
pageIndex: this.pagesMapper.getPageId(pageIndex+1)-1,\
\
});\
\
}\
\
getOutline(){\
\
returnthis.messageHandler.sendWithPromise("GetOutline",null);\
\
}\
\
getOptionalContentConfig(renderingIntent){\
\
constname="GetOptionalContentConfig";\
\
// NOTE: We \*only\* cache the worker-response, and we purposely ignore\
\
// errors since otherwise all rendering would be completely broken.\
\
returnthis.#methodPromises\
\
.getOrInsertComputed(name,()=>\
\
this.messageHandler.sendWithPromise(name,null).catch(reason=>{\
\
warn(\`${name}: "${reason}".\`);\
\
returnnull;\
\
})\
\
)\
\
.then(data=>newOptionalContentConfig(data,renderingIntent));\
\
}\
\
getPermissions(){\
\
returnthis.messageHandler.sendWithPromise("GetPermissions",null);\
\
}\
\
getMetadata(){\
\
constname="GetMetadata";\
\
returnthis.#methodPromises.getOrInsertComputed(name,()=>\
\
this.messageHandler.sendWithPromise(name,null).then(results=>({\
\
info: results\[0\],\
\
metadata: results\[1\] ? newMetadata(results\[1\]) : null,\
\
contentDispositionFilename: this.#fullReader?.filename??null,\
\
contentLength: this.#fullReader?.contentLength??null,\
\
hasStructTree: results\[2\],\
\
}))\
\
);\
\
}\
\
getMarkInfo(){\
\
returnthis.messageHandler.sendWithPromise("GetMarkInfo",null);\
\
}\
\
asyncstartCleanup(keepLoadedFonts=false){\
\
if(this.destroyed){\
\
return;// No need to manually clean-up when destruction has started.\
\
}\
\
awaitthis.messageHandler.sendWithPromise("Cleanup",null);\
\
for(constpageofthis.#pageCache.values()){\
\
constcleanupSuccessful=page.cleanup();\
\
if(!cleanupSuccessful){\
\
thrownewError(\
\
\`startCleanup: Page ${page.pageNumber} is currently rendering.\`\
\
);\
\
}\
\
}\
\
this.commonObjs.clear();\
\
if(!keepLoadedFonts){\
\
this.fontLoader.clear();\
\
}\
\
// Keep the renderer worker's document-level state in sync with the main\
\
// thread.\
\
this.rendererWorker?.cleanup(keepLoadedFonts);\
\
this.#methodPromises.clear();\
\
this.filterFactory.destroy(/\\* keepHCM = \*/true);\
\
TextLayer.cleanup();\
\
}\
\
cleanupPage(pageProxyId){\
\
if(!this.destroyed){\
\
// Release cached frames in the parsing worker.\
\
this.messageHandler.send("CleanupPage",{ pageProxyId });\
\
}\
\
this.rendererWorker?.cleanupPage(pageProxyId);\
\
}\
\
cachedPageNumber(ref){\
\
if(!isRefProxy(ref)){\
\
returnnull;\
\
}\
\
constrefStr=ref.gen===0 ? \`${ref.num}R\` : \`${ref.num}R${ref.gen}\`;\
\
constpageIndex=this.#pageRefCache.get(refStr);\
\
if(pageIndex>=0){\
\
constpageNumber=this.pagesMapper.getPageNumber(pageIndex+1);\
\
if(pageNumber!==0){\
\
returnpageNumber;\
\
}\
\
}\
\
returnnull;\
\
}\
\
}\
\
/\*\*\
\
\\* Allows controlling of the rendering tasks.\
\
\*/\
\
classRenderTask{\
\
\_internalRenderTask=null;\
\
/\*\*\
\
\\* Callback for incremental rendering -- a function that will be called\
\
\\* each time the rendering is paused. To continue rendering call the\
\
\\* function that is the first argument to the callback.\
\
\\* @type {Function}\
\
\*/\
\
onContinue=null;\
\
/\*\*\
\
\\* A function that will be synchronously called when the rendering tasks\
\
\\* finishes with an error (either because of an actual error, or because the\
\
\\* rendering is cancelled).\
\
\\* @type {Function}\
\
\\* @param {Error} error\
\
\*/\
\
onError=null;\
\
/\*\*\
\
\\* Callback invoked after a frame from the renderer worker has been drawn\
\
\\* onto the canvas, including the final one.\
\
\\* @type {Function}\
\
\*/\
\
onFrame=null;\
\
constructor(internalRenderTask){\
\
this.\_internalRenderTask=internalRenderTask;\
\
if(typeofPDFJSDev==="undefined"\|\|PDFJSDev.test("TESTING")){\
\
// For testing purposes.\
\
Object.defineProperty(this,"getOperatorList",{\
\
value: ()=>this.\_internalRenderTask.operatorList,\
\
});\
\
}\
\
}\
\
/\*\*\
\
\\* Promise for rendering task completion.\
\
\\* @type {Promise<void>}\
\
\*/\
\
getpromise(){\
\
returnthis.\_internalRenderTask.capability.promise;\
\
}\
\
/\*\*\
\
\\* Cancels the rendering task. If the task is currently rendering it will\
\
\\* not be cancelled until graphics pauses with a timeout. The promise that\
\
\\* this object extends will be rejected when cancelled.\
\
\\* @param {number} \[extraDelay\]\
\
\*/\
\
cancel(extraDelay=0){\
\
this.\_internalRenderTask.cancel(/\\* error = \*/null,extraDelay);\
\
}\
\
/\*\*\
\
\\* Whether form fields are rendered separately from the main operatorList.\
\
\\* @type {boolean}\
\
\*/\
\
getseparateAnnots(){\
\
const{ separateAnnots }=this.\_internalRenderTask.operatorList;\
\
if(!separateAnnots){\
\
returnfalse;\
\
}\
\
const{ annotationCanvasMap }=this.\_internalRenderTask;\
\
return(\
\
separateAnnots.form\|\|\
\
(separateAnnots.canvas&&annotationCanvasMap?.size>0)\
\
);\
\
}\
\
getimageCoordinates(){\
\
returnthis.\_internalRenderTask.imageCoordinates\|\|null;\
\
}\
\
/\*\*\
\
\\* @type {boolean} Whether this render task draws in a renderer worker.\
\
\*/\
\
getisWorkerRendering(){\
\
returnthis.\_internalRenderTask.isWorkerRendering;\
\
}\
\
}\
\
/\*\*\
\
\\* For internal use only.\
\
\\* @ignore\
\
\*/\
\
classInternalRenderTask{\
\
#dependencyTracker =null;\
\
#imagesTracker =null;\
\
#rAF =null;\
\
#rendererTask =null;\
\
capability=createPromiseCapability();\
\
static #canvasInUse =newWeakSet();\
\
constructor({\
\
callback,\
\
params,\
\
objs,\
\
commonObjs,\
\
annotationCanvasMap,\
\
operatorList,\
\
pageIndex,\
\
pageProxyId,\
\
canvasFactory,\
\
filterFactory,\
\
useRequestAnimationFrame =false,\
\
pdfBug =false,\
\
pageColors =null,\
\
operationsFilter =null,\
\
rendererWorker =null,\
\
enableWebGPU =false,\
\
}){\
\
this.callback=callback;\
\
this.params=params;\
\
this.objs=objs;\
\
this.commonObjs=commonObjs;\
\
this.annotationCanvasMap=annotationCanvasMap;\
\
this.operatorListIdx=null;\
\
this.operatorList=operatorList;\
\
this.\_pageIndex=pageIndex;\
\
this.canvasFactory=canvasFactory;\
\
this.filterFactory=filterFactory;\
\
this.\_pdfBug=pdfBug;\
\
this.pageColors=pageColors;\
\
this.running=false;\
\
this.graphicsReadyCallback=null;\
\
this.graphicsReady=false;\
\
this.\_useRequestAnimationFrame=\
\
useRequestAnimationFrame===true&&typeofwindow!=="undefined";\
\
this.cancelled=false;\
\
this.task=newRenderTask(this);\
\
// caching this-bound methods\
\
this.\_cancelBound=this.cancel.bind(this);\
\
this.\_continueBound=this.\_continue.bind(this);\
\
this.\_scheduleNextBound=this.\_scheduleNext.bind(this);\
\
this.\_nextBound=this.\_next.bind(this);\
\
this.\_canvas=params.canvas;\
\
this.\_canvasContext=params.canvas ? null : params.canvasContext;\
\
this.\_operationsFilter=operationsFilter;\
\
this.enableWebGPU=enableWebGPU;\
\
this.#rendererTask =\
\
rendererWorker?.createRenderTask({\
\
pageProxyId,\
\
operatorList,\
\
params,\
\
pageColors,\
\
canvasFactory,\
\
annotationCanvasMap,\
\
onFrame: ()=>this.task.onFrame?.(),\
\
onError: reason=>this.cancel(reason),\
\
})??null;\
\
}\
\
getcompleted(){\
\
// Ignoring errors, since we only want to know when rendering is\
\
// no longer pending.\
\
returnthis.capability.promise.catch(noopFn);\
\
}\
\
getisWorkerRendering(){\
\
return!!this.#rendererTask;\
\
}\
\
getimageCoordinates(){\
\
returnthis.#rendererTask\
\
? this.#rendererTask.imageCoordinates\
\
: this.#imagesTracker?.take();\
\
}\
\
getrecordedBBoxes(){\
\
returnthis.#rendererTask\
\
? this.#rendererTask.recordedBBoxes\
\
: this.#dependencyTracker?.take();\
\
}\
\
getdebugMetadata(){\
\
returnthis.#dependencyTracker?.takeDebugMetadata()??null;\
\
}\
\
asyncinitializeGraphics({ transparency =false, optionalContentConfig }){\
\
if(this.cancelled){\
\
return;\
\
}\
\
if(this.\_canvas){\
\
if(InternalRenderTask.#canvasInUse.has(this.\_canvas)){\
\
thrownewError(\
\
"Cannot use the same canvas during multiple render() operations. "+\
\
"Use different canvas or ensure previous operations were "+\
\
"cancelled or completed."\
\
);\
\
}\
\
InternalRenderTask.#canvasInUse.add(this.\_canvas);\
\
}\
\
if(this.\_pdfBug&&globalThis.StepperManager?.enabled){\
\
this.stepper=globalThis.StepperManager.create(this.\_pageIndex);\
\
this.stepper.init(this.operatorList);\
\
this.stepper.nextBreakPoint=this.stepper.getNextBreakPoint();\
\
}\
\
if(this.#rendererTask){\
\
constinitialized=awaitthis.#rendererTask.initialize(\
\
transparency,\
\
optionalContentConfig\
\
);\
\
if(this.cancelled){\
\
return;\
\
}\
\
if(!initialized){\
\
this.#rendererTask =null;\
\
}\
\
}\
\
if(!this.#rendererTask){\
\
const{\
\
viewport,\
\
transform,\
\
background,\
\
recordOperations,\
\
recordImages,\
\
recordForDebugger,\
\
}=this.params;\
\
// When printing in Firefox, we get a specific context in mozPrintCallback\
\
// which cannot be created from the canvas itself.\
\
constcanvasContext=\
\
this.\_canvasContext\|\|\
\
this.canvasFactory.getNoAlphaContext(this.\_canvas);\
\
const{ dependencyTracker, imagesTracker }=createCanvasTrackers(\
\
this.\_canvas,\
\
this.operatorList.fnArray.length,\
\
{\
\
recordOperations,\
\
recordImages,\
\
recordDebugMetadata: recordForDebugger,\
\
}\
\
);\
\
// Only root trackers support take().\
\
this.#dependencyTracker =dependencyTracker;\
\
this.#imagesTracker =imagesTracker;\
\
this.gfx=newCanvasGraphics(\
\
canvasContext,\
\
this.commonObjs,\
\
this.objs,\
\
this.canvasFactory,\
\
this.filterFactory,\
\
{\
\
optionalContentConfig,\
\
pixelRatio: OutputScale.pixelRatio,\
\
enableWebGPU: this.enableWebGPU,\
\
},\
\
this.annotationCanvasMap,\
\
this.pageColors,\
\
dependencyTracker,\
\
imagesTracker\
\
);\
\
this.gfx.beginDrawing({\
\
transform,\
\
viewport,\
\
transparency,\
\
background,\
\
});\
\
}\
\
this.operatorListIdx=0;\
\
this.graphicsReady=true;\
\
this.graphicsReadyCallback?.();\
\
}\
\
cancel(error=null,extraDelay=0){\
\
this.running=false;\
\
this.cancelled=true;\
\
this.#rendererTask?.cancel();\
\
this.gfx?.endDrawing();\
\
if(this.#rAF){\
\
window.cancelAnimationFrame(this.#rAF);\
\
this.#rAF =null;\
\
}\
\
InternalRenderTask.#canvasInUse.delete(this.\_canvas);\
\
error\|\|=newRenderingCancelledException(\
\
\`Rendering cancelled, page ${this.\_pageIndex+1}\`,\
\
extraDelay\
\
);\
\
this.callback(error);\
\
this.task.onError?.(error);\
\
}\
\
operatorListChanged(){\
\
if(!this.graphicsReady){\
\
this.graphicsReadyCallback\|\|=this.\_continueBound;\
\
return;\
\
}\
\
this.#dependencyTracker?.growOperationsCount(\
\
this.operatorList.fnArray.length\
\
);\
\
this.stepper?.updateOperatorList(this.operatorList);\
\
if(this.running){\
\
return;\
\
}\
\
this.\_continue();\
\
}\
\
\_continue(){\
\
this.running=true;\
\
if(this.cancelled){\
\
return;\
\
}\
\
if(this.task.onContinue){\
\
this.task.onContinue(this.\_scheduleNextBound);\
\
}else{\
\
this.\_scheduleNext();\
\
}\
\
}\
\
\_scheduleNext(){\
\
if(this.\_useRequestAnimationFrame){\
\
this.#rAF =window.requestAnimationFrame(()=>{\
\
this.#rAF =null;\
\
this.\_nextBound().catch(this.\_cancelBound);\
\
});\
\
}else{\
\
Promise.resolve().then(this.\_nextBound).catch(this.\_cancelBound);\
\
}\
\
}\
\
async\_next(){\
\
if(this.cancelled){\
\
return;\
\
}\
\
const{ operatorList }=this;\
\
const{ lastChunk }=operatorList;\
\
if(this.#rendererTask){\
\
this.operatorListIdx=awaitthis.#rendererTask.executeOperatorList(\
\
operatorList,\
\
this.operatorListIdx,\
\
this.\_operationsFilter\
\
);\
\
if(this.cancelled){\
\
return;\
\
}\
\
if(\
\
this.operatorListIdx!==operatorList.argsArray.length\|\|\
\
lastChunk!==operatorList.lastChunk\
\
){\
\
// Send operator list updates received while waiting.\
\
this.\_continue();\
\
return;\
\
}\
\
}else{\
\
this.operatorListIdx=this.gfx.executeOperatorList(\
\
operatorList,\
\
this.operatorListIdx,\
\
this.\_continueBound,\
\
/\\* errorCallback = \*/null,\
\
this.stepper,\
\
this.\_operationsFilter\
\
);\
\
}\
\
if(this.operatorListIdx===operatorList.argsArray.length){\
\
this.running=false;\
\
if(lastChunk){\
\
this.gfx?.endDrawing();\
\
InternalRenderTask.#canvasInUse.delete(this.\_canvas);\
\
this.callback();\
\
}\
\
}\
\
}\
\
}\
\
/\\*\\* @type {string} \*/\
\
constversion=\
\
typeofPDFJSDev!=="undefined" ? PDFJSDev.eval("BUNDLE\_VERSION") : null;\
\
/\\*\\* @type {string} \*/\
\
constbuild=\
\
typeofPDFJSDev!=="undefined" ? PDFJSDev.eval("BUNDLE\_BUILD") : null;\
\
export{\
\
build,\
\
getDocument,\
\
PDFDataRangeTransport,\
\
PDFDocumentLoadingTask,\
\
PDFDocumentProxy,\
\
PDFPageProxy,\
\
PDFWorker,\
\
RenderTask,\
\
version,\
\
};\
\
You can’t perform that action at this time.