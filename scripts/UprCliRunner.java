import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.PrintStream;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.ResourceBundle;

/**
 * Reflection-based Java launcher for UPR-FVX v1.6.4 CLI (compiled to Java 17 bytecode,
 * executed by UPR-FVX's embedded Java 25 JRE).
 *
 * Fixes two upstream bugs in UPR-FVX v1.6.4 CliRandomizer:
 * 1. CliRandomizer's static RomOpener never calls setExtraMemoryAvailable(true),
 *    causing every 3DS ROM (.3ds/.cia/.cxi) to fail with EXTRA_MEMORY_NOT_AVAILABLE
 *    even when launched with -Xmx4608M.
 * 2. CliRandomizer.performDirectRandomization discards GameRandomizer$Results, silently
 *    printing "Randomized successfully!" with an empty 3-byte .log when saveRom() or
 *    randomization throws an exception.
 */
public class UprCliRunner {
    public static void main(String[] args) {
        try {
            int exitCode = run(args);
            System.exit(exitCode);
        } catch (Throwable t) {
            t.printStackTrace(System.err);
            System.exit(1);
        }
    }

    private static int run(String[] args) throws Exception {
        String sourceRom = null;
        String outputRom = null;
        String settingsStr = null;
        String seedStr = null;
        String updatePath = null;
        boolean saveAsDirectory = false;
        boolean saveLog = false;

        for (int i = 0; i < args.length; i++) {
            switch (args[i]) {
                case "-i":
                    if (i + 1 < args.length) sourceRom = args[++i];
                    break;
                case "-o":
                    if (i + 1 < args.length) outputRom = args[++i];
                    break;
                case "-S":
                    if (i + 1 < args.length) settingsStr = args[++i];
                    break;
                case "-z":
                    if (i + 1 < args.length) seedStr = args[++i];
                    break;
                case "-u":
                    if (i + 1 < args.length) updatePath = args[++i];
                    break;
                case "-d":
                    saveAsDirectory = true;
                    break;
                case "-l":
                    saveLog = true;
                    break;
                default:
                    break;
            }
        }

        if (sourceRom == null || outputRom == null || settingsStr == null) {
            System.err.println("ERROR: Missing required arguments (-i, -o, -S).");
            return 1;
        }

        Class<?> settingsClass = Class.forName("com.uprfvx.random.Settings");
        Method fromString = settingsClass.getMethod("fromString", String.class);
        Object settings = fromString.invoke(null, settingsStr);

        long seed;
        if (seedStr != null) {
            seed = Long.parseLong(seedStr);
        } else {
            Class<?> seedPicker = Class.forName("com.uprfvx.random.random.SeedPicker");
            seed = (Long) seedPicker.getMethod("pickSeed").invoke(null);
        }

        Class<?> cliClass = Class.forName("com.uprfvx.random.cli.CliRandomizer");
        Field openerField = cliClass.getDeclaredField("romOpener");
        openerField.setAccessible(true);
        Object opener = openerField.get(null);

        if (Runtime.getRuntime().maxMemory() >= 3_500_000_000L) {
            Method setMem = opener.getClass().getMethod("setExtraMemoryAvailable", boolean.class);
            setMem.invoke(opener, Boolean.TRUE);
        }

        Field bundleField = cliClass.getDeclaredField("bundle");
        bundleField.setAccessible(true);
        ResourceBundle bundle = (ResourceBundle) bundleField.get(null);

        File srcFile = new File(sourceRom);
        Method openRomFile = opener.getClass().getMethod("openRomFile", File.class);
        Object openResults = openRomFile.invoke(opener, srcFile);
        boolean openOk = (Boolean) openResults.getClass().getMethod("wasOpeningSuccessful").invoke(openResults);
        if (!openOk) {
            Object failType = openResults.getClass().getMethod("getFailType").invoke(openResults);
            System.out.println("ERROR: Could not load " + srcFile.getAbsolutePath() + "; " + failType);
            return 1;
        }

        Object romHandler = openResults.getClass().getMethod("getRomHandler").invoke(openResults);
        Class<?> romHandlerIface = Class.forName("com.uprfvx.romio.romhandlers.RomHandler");
        int gen = (Integer) romHandlerIface.getMethod("generationOfPokemon").invoke(romHandler);

        if (updatePath != null && (gen == 6 || gen == 7)) {
            romHandlerIface.getMethod("loadGameUpdate", String.class).invoke(romHandler, updatePath);
            saveAsDirectory = true;
        }
        if (saveAsDirectory && gen != 6 && gen != 7) {
            saveAsDirectory = false;
        }

        settingsClass.getMethod("tweakForRom", romHandlerIface).invoke(settings, romHandler);

        if (gen == 6) {
            guardGen6FieldItemsBug(romHandler, settings, settingsClass);
        }

        File outFile = new File(outputRom);
        if (!saveAsDirectory) {
            List<String> exts = new ArrayList<>(Arrays.asList("sgb", "gbc", "gba", "nds", "cxi"));
            String defaultExt = (String) romHandlerIface.getMethod("getDefaultExtension").invoke(romHandler);
            exts.remove(defaultExt);
            Class<?> fnf = Class.forName("filefunctions.FileNameFunctions");
            Method fixFilename = fnf.getMethod("fixFilename", File.class, String.class, List.class);
            outFile = (File) fixFilename.invoke(null, outFile, defaultExt, exts);
        }

        String finalOutPath = outFile.getAbsolutePath();
        Class<?> cpgClass = Class.forName("com.uprfvx.romio.graphics.packs.CustomPlayerGraphics");
        Class<?> grClass = Class.forName("com.uprfvx.random.GameRandomizer");
        Constructor<?> grCtor = grClass.getConstructor(
            settingsClass, cpgClass, romHandlerIface, ResourceBundle.class, boolean.class
        );
        Object gameRandomizer = grCtor.newInstance(settings, null, romHandler, bundle, saveAsDirectory);

        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        PrintStream logPs = new PrintStream(baos, false, "UTF-8");
        Method randomizeMethod = grClass.getMethod("randomize", String.class, PrintStream.class, long.class);
        Object results = randomizeMethod.invoke(gameRandomizer, finalOutPath, logPs, seed);
        logPs.close();

        boolean saveOk = (Boolean) results.getClass().getMethod("wasSaveSuccessful").invoke(results);
        if (!saveOk) {
            System.err.println("ERROR: Randomization/save failed!");
            Exception saveEx = (Exception) results.getClass().getMethod("getException").invoke(results);
            if (saveEx != null) {
                saveEx.printStackTrace(System.err);
            }
            return 1;
        }

        boolean logOk = (Boolean) results.getClass().getMethod("wasLogSuccessful").invoke(results);
        if (!logOk) {
            System.err.println("WARNING: Log generation failed:");
            Exception logEx = (Exception) results.getClass().getMethod("getLogException").invoke(results);
            if (logEx != null) {
                logEx.printStackTrace(System.err);
            }
        }

        if (saveLog) {
            byte[] logBytes = baos.toByteArray();
            try (FileOutputStream fos = new FileOutputStream(finalOutPath + ".log")) {
                fos.write(0xEF);
                fos.write(0xBB);
                fos.write(0xBF);
                fos.write(logBytes);
            }
        }

        System.out.println("Randomized successfully!");
        return 0;
    }

    /**
     * Fixes upstream UPR-FVX v1.6.4 bug in Gen6RomHandler.setFieldItemIds:
     * getFieldItemIds() reads Gen6Constants.getFieldItemCount(romType) entries (240 for ORAS),
     * while setFieldItemIds() iterates until AMX.decData.length without checking iter.hasNext().
     * On ORAS Rev 2 (and any Gen 6 ROM whose script AMX has trailing bytes past offset + count*12),
     * setFieldItemIds() throws NoSuchElementException. Detect that exact condition up-front and
     * safely keep field items unchanged rather than crashing or corrupting the script.
     */
    private static void guardGen6FieldItemsBug(Object romHandler, Object settings, Class<?> settingsClass) {
        try {
            if (!"Gen6RomHandler".equals(romHandler.getClass().getSimpleName())) return;
            Object mod = settingsClass.getMethod("getFieldItemsMod").invoke(settings);
            if (mod == null || "UNCHANGED".equals(mod.toString())) return;

            Object romEntry = romHandler.getClass().getMethod("getRomEntry").invoke(romHandler);
            int scriptNum = (Integer) romEntry.getClass().getMethod("getIntValue", String.class)
                .invoke(romEntry, "FieldItemsScriptNumber");
            int offset = (Integer) romEntry.getClass().getMethod("getIntValue", String.class)
                .invoke(romEntry, "FieldItemsOffset");
            String scriptsFile = (String) romEntry.getClass().getMethod("getFile", String.class)
                .invoke(romEntry, "Scripts");
            int romType = (Integer) romEntry.getClass().getMethod("getRomType").invoke(romEntry);

            Class<?> gen6Const = Class.forName("com.uprfvx.romio.constants.Gen6Constants");
            int count = (Integer) gen6Const.getMethod("getFieldItemCount", int.class).invoke(null, romType);

            Class<?> abs3ds = Class.forName("com.uprfvx.romio.romhandlers.Abstract3DSRomHandler");
            Method readGarc = abs3ds.getDeclaredMethod("readGARC", String.class, boolean.class);
            readGarc.setAccessible(true);
            Object garc = readGarc.invoke(romHandler, scriptsFile, Boolean.TRUE);
            byte[] scriptBytes = (byte[]) garc.getClass().getMethod("getFile", int.class).invoke(garc, scriptNum);

            Class<?> amxClass = Class.forName("com.uprfvx.romio.ctr.AMX");
            Object amx = amxClass.getConstructor(byte[].class).newInstance((Object) scriptBytes);
            byte[] decData = (byte[]) amxClass.getField("decData").get(amx);

            if (offset + count * 12 < decData.length) {
                Class<?> modEnum = Class.forName("com.uprfvx.random.Settings$FieldItemsMod");
                @SuppressWarnings({"unchecked", "rawtypes"})
                Object unchanged = Enum.valueOf((Class<? extends Enum>) modEnum, "UNCHANGED");
                settingsClass.getMethod("setFieldItemsMod", modEnum).invoke(settings, unchanged);
                System.out.println(
                    "WARNING: Gen 6 Field Items skipped automatically (AMX script length "
                    + decData.length + " > " + (offset + count * 12) + " for this ROM revision)."
                );
            }
        } catch (Throwable ignored) {
            // Never block randomization if reflection check cannot inspect AMX
        }
    }
}
