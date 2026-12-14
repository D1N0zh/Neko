package com.neko.finance;

import android.content.Context;
import android.os.Build;
import android.util.Log;

import com.google.ai.edge.litertlm.Backend;
import com.google.ai.edge.litertlm.Conversation;
import com.google.ai.edge.litertlm.ConversationConfig;
import com.google.ai.edge.litertlm.Engine;
import com.google.ai.edge.litertlm.EngineConfig;
import com.google.ai.edge.litertlm.SamplerConfig;
import com.google.ai.edge.litertlm.ThinkingConfig;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

final class LocalExpenseAnalysis {
    private static final String TAG = "KoinLocalAnalysis";
    private static final String MODEL_FILE = "qwen3_0.6b_nothink_q4_block32_ekv1280.litertlm";
    private static final String MODEL_URL = "https://huggingface.co/litert-community/Qwen3-0.6B-int4"
            + "/resolve/01d8620f3233a158edc2aa2c84f5d5e3fa0c02c0/" + MODEL_FILE;
    private static final String MODEL_SHA256 =
            "2df6821ec12702dafd33915e7a1a1adc7c4b053f3672fd9555dfaf3a114c4139";
    private static final long MODEL_BYTES = 347_251_840L;
    private static final ExecutorService WORKER = Executors.newSingleThreadExecutor();

    interface Listener {
        void onState(String state, String detail);
    }

    private final File model;
    private final File cache;
    private final AtomicBoolean busy = new AtomicBoolean();
    private volatile boolean closed;

    LocalExpenseAnalysis(Context context) {
        model = new File(context.getNoBackupFilesDir(), MODEL_FILE);
        cache = new File(context.getCacheDir(), "local-analysis");
    }

    boolean supported() {
        return Build.SUPPORTED_64_BIT_ABIS.length > 0;
    }

    boolean hasModel() {
        return model.isFile() && model.length() == MODEL_BYTES;
    }

    boolean isBusy() {
        return busy.get();
    }

    void close() {
        closed = true;
    }

    void download(Listener listener) {
        submit(listener, () -> {
            if (!hasModel()) downloadModel(listener);
            return "";
        }, "modelReady", "downloadFailed");
    }

    void analyze(String prompt, Listener listener) {
        if (prompt == null || prompt.trim().isEmpty() || prompt.length() > 2700) {
            listener.onState("analysisFailed", "");
            return;
        }
        submit(listener, () -> {
            if (!hasModel()) throw new IOException("Model unavailable");
            if (!cache.isDirectory() && !cache.mkdirs()) throw new IOException("Cannot create cache");
            EngineConfig config = new EngineConfig(model.getPath(),
                    new Backend.CPU(4, null), null, null, 1280, null, cache.getPath());
            try (Engine engine = new Engine(config)) {
                engine.initialize();
                if (closed) return "";
                ConversationConfig conversationConfig = new ConversationConfig(null,
                        Collections.emptyList(), Collections.emptyList(), new SamplerConfig(1, 1.0, 0.0, 0));
                try (Conversation conversation = engine.createConversation(conversationConfig)) {
                    String answer = conversation.sendMessage(prompt, Collections.emptyMap(),
                            null, null, null, 180, new ThinkingConfig(false, 0)).toString().trim();
                    if (answer.isEmpty()) throw new IOException("No model output");
                    return answer;
                }
            }
        }, "answer", "analysisFailed");
    }

    private interface Operation {
        String run() throws Exception;
    }

    private void submit(Listener listener, Operation operation, String success, String failure) {
        if (closed) return;
        if (!supported()) {
            listener.onState("unsupported", "");
            return;
        }
        if (!busy.compareAndSet(false, true)) return;
        WORKER.execute(() -> {
            String state = success;
            String detail = "";
            try {
                if (!closed) detail = operation.run();
            } catch (Exception | LinkageError error) {
                // Native error messages can include model input. Keep logs limited to error type.
                Log.w(TAG, failure + ": " + error.getClass().getSimpleName());
                state = failure;
            } finally {
                busy.set(false);
            }
            if (!closed) listener.onState(state, detail);
        });
    }

    private void downloadModel(Listener listener) throws Exception {
        if (model.getParentFile().getUsableSpace() < MODEL_BYTES + 32L * 1024 * 1024) {
            throw new IOException("Insufficient space");
        }
        HttpURLConnection connection = (HttpURLConnection) new URL(MODEL_URL).openConnection();
        File temporary = File.createTempFile("koin-model-", ".part", model.getParentFile());
        try {
            connection.setConnectTimeout(20_000);
            connection.setReadTimeout(20_000);
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) {
                throw new IOException("Unexpected model download response");
            }
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long total = 0;
            int previousProgress = -1;
            try (InputStream input = new DigestInputStream(connection.getInputStream(), digest);
                 FileOutputStream output = new FileOutputStream(temporary)) {
                byte[] buffer = new byte[128 * 1024];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    if (closed) return;
                    total += read;
                    if (total > MODEL_BYTES) throw new IOException("Model exceeds expected size");
                    output.write(buffer, 0, read);
                    int progress = (int) (total * 100 / MODEL_BYTES);
                    if (progress != previousProgress) {
                        previousProgress = progress;
                        listener.onState("progress", Integer.toString(progress));
                    }
                }
                output.getFD().sync();
            }
            byte[] expected = new byte[32];
            for (int i = 0; i < expected.length; i++) {
                expected[i] = (byte) Integer.parseInt(MODEL_SHA256.substring(i * 2, i * 2 + 2), 16);
            }
            if (total != MODEL_BYTES || !Arrays.equals(digest.digest(), expected)) {
                throw new IOException("Model verification failed");
            }
            if (!closed) Files.move(temporary.toPath(), model.toPath(),
                    StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            connection.disconnect();
            if (temporary.exists() && !temporary.delete()) Log.w(TAG, "Cannot remove partial model");
        }
    }
}
