package org.oneedtech.inspect.vc.obm;

import static org.oneedtech.inspect.schema.SchemaType.JSON;

import com.google.common.io.CharSource;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.oneedtech.inspect.core.Inspector.Behavior;
import org.oneedtech.inspect.core.report.Report;
import org.oneedtech.inspect.schema.JsonSchemaMapper;
import org.oneedtech.inspect.schema.SchemaKey;
import org.oneedtech.inspect.test.PrintHelper;
import org.oneedtech.inspect.util.resource.ResourceType;
import org.oneedtech.inspect.util.resource.StringResource;
import org.oneedtech.inspect.vc.OB30Inspector;
import org.oneedtech.inspect.vc.probe.InlineJsonSchemaProbe;

/**
 * 記述子入りのバッジを、1EdTech の検証ツールの OB30Inspector に通す（scripts/1edtech-validator/run.sh が使う）。
 * このルールの JSON Schema は手元の写しを読み、失効リストは localhost で配る。ネットワークは使わない。
 */
public class ObmBadgeTest {
  @Test
  void run() throws Exception {
    SchemaKey schema = new SchemaKey.Builder().type(JSON)
        .uri(System.getProperty("obm.schemaUrl"))
        .path("obm/schema.json").build();
    JsonSchemaMapper.register(schema);
    InlineJsonSchemaProbe.registerLocalSchema(schema);

    String dir = System.getProperty("obm.badges");
    Path statusList = Path.of(dir, "status-list.json");
    HttpServer server = null;
    if (Files.exists(statusList)) {
      server = HttpServer.create(new InetSocketAddress("localhost", 8000), 0);
      server.createContext("/status/1", exchange -> {
        byte[] body = Files.readAllBytes(statusList);
        exchange.getResponseHeaders().add("Content-Type", "application/vc+ld+json");
        exchange.sendResponseHeaders(200, body.length);
        exchange.getResponseBody().write(body);
        exchange.close();
      });
      server.start();
    }

    OB30Inspector validator = new OB30Inspector.Builder().set(Behavior.TEST_INCLUDE_SUCCESS, true).build();
    for (String name : System.getProperty("obm.files").split(",")) {
      String json = Files.readString(Path.of(dir, name));
      Report report = validator.run(new StringResource(CharSource.wrap(json), name, ResourceType.JSON));
      System.out.println("===== " + name + " =====");
      PrintHelper.print(report, true);
      System.out.println("===== RESULT " + name + ": " + report.getOutcome());
    }
    if (server != null) server.stop(0);
  }
}
