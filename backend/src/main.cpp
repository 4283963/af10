#include "crow.h"
#include "data_filter.h"
#include <chrono>
#include <mutex>
#include <set>
#include <random>
#include <thread>
#include <cstdio>
#include <cstring>

class SeafoodMonitor {
public:
    static constexpr size_t JSON_BUF_SIZE = 768;

    SeafoodMonitor() : filter_(30, 0.5) {
        base_salinity_ = 32.0;
        base_oxygen_ = 6.5;
        running_ = false;
        raw_salinity_hist_ = 0.0;
        raw_oxygen_hist_ = 0.0;
        filtered_salinity_hist_ = 0.0;
        filtered_oxygen_hist_ = 0.0;
        filtered_temp_hist_ = 0.0;
        raw_temp_hist_ = 0.0;
        oxygen_dropping_ = false;
        drop_timer_ = 0;
        alarm_active_ = false;
        alarm_sent_ = false;
        std::memset(json_buf_, 0, sizeof(json_buf_));
    }

    void start_sensor_simulation() {
        running_ = true;
        sensor_thread_ = std::thread([this]() {
            std::random_device rd;
            gen_ = std::mt19937(rd());
            noise_dist_ = std::normal_distribution<>(0, 0.02);
            bubble_dist_ = std::uniform_real_distribution<>(0, 1);
            event_dist_ = std::uniform_real_distribution<>(0, 1);

            while (running_) {
                auto now = std::chrono::system_clock::now();
                auto timestamp = std::chrono::duration_cast<std::chrono::milliseconds>(
                    now.time_since_epoch()).count();

                double salinity_noise = noise_dist_(gen_);
                double oxygen_noise = noise_dist_(gen_) * 2.0;

                if (bubble_dist_(gen_) < 0.15) {
                    salinity_noise += bubble_dist_(gen_) > 0.5 ? 0.8 : -0.6;
                    oxygen_noise += bubble_dist_(gen_) > 0.5 ? 1.5 : -1.2;
                }

                if (!oxygen_dropping_ && event_dist_(gen_) < 0.0008) {
                    oxygen_dropping_ = true;
                    drop_timer_ = 0;
                }

                if (oxygen_dropping_) {
                    drop_timer_++;
                    if (drop_timer_ < 60) {
                        oxygen_noise -= 0.12;
                    } else if (drop_timer_ < 120) {
                        oxygen_noise -= 0.06;
                    } else {
                        oxygen_dropping_ = false;
                        drop_timer_ = 0;
                    }
                }

                raw_data_.salinity = base_salinity_ + salinity_noise;
                raw_data_.oxygen = base_oxygen_ + oxygen_noise;
                raw_data_.temperature = 18.0 + noise_dist_(gen_);
                raw_data_.timestamp = timestamp;

                const auto& filtered = filter_.filter(raw_data_);

                raw_salinity_hist_ = raw_data_.salinity;
                raw_oxygen_hist_ = raw_data_.oxygen;
                raw_temp_hist_ = raw_data_.temperature;
                filtered_salinity_hist_ = filtered.salinity;
                filtered_oxygen_hist_ = filtered.oxygen;
                filtered_temp_hist_ = filtered.temperature;

                bool is_alarm = filter_.is_oxygen_alarm();
                if (is_alarm && !alarm_sent_) {
                    alarm_active_ = true;
                    alarm_sent_ = true;
                } else if (!is_alarm && alarm_sent_) {
                    alarm_active_ = false;
                    alarm_sent_ = false;
                    filter_.clear_oxygen_alarm();
                }

                broadcast_data(raw_data_, filtered, is_alarm);

                std::this_thread::sleep_for(std::chrono::milliseconds(33));
            }
        });
    }

    void stop() {
        running_ = false;
        if (sensor_thread_.joinable()) {
            sensor_thread_.join();
        }
    }

    void add_connection(crow::websocket::connection* conn) {
        std::lock_guard<std::mutex> lock(mutex_);
        connections_.insert(conn);
    }

    void remove_connection(crow::websocket::connection* conn) {
        std::lock_guard<std::mutex> lock(mutex_);
        connections_.erase(conn);
    }

private:
    void broadcast_data(const DataFilter::SensorData& raw,
                       const DataFilter::SensorData& filtered,
                       bool alarm) {

        int written;
        if (alarm) {
            written = std::snprintf(json_buf_, JSON_BUF_SIZE,
                R"({"raw":{"salinity":%.4f,"oxygen":%.4f,"temperature":%.3f,"timestamp":%llu},)"
                R"("filtered":{"salinity":%.4f,"oxygen":%.4f,"temperature":%.3f,"timestamp":%llu},)"
                R"("alarm":{"oxygen_emergency":true,"slope":%.2f,"message":"3号大虾池缺氧了，快去救鱼！"}})",
                raw.salinity, raw.oxygen, raw.temperature,
                static_cast<unsigned long long>(raw.timestamp),
                filtered.salinity, filtered.oxygen, filtered.temperature,
                static_cast<unsigned long long>(filtered.timestamp),
                filter_.get_oxygen_slope());
        } else {
            written = std::snprintf(json_buf_, JSON_BUF_SIZE,
                R"({"raw":{"salinity":%.4f,"oxygen":%.4f,"temperature":%.3f,"timestamp":%llu},)"
                R"("filtered":{"salinity":%.4f,"oxygen":%.4f,"temperature":%.3f,"timestamp":%llu},)"
                R"("alarm":{"oxygen_emergency":false}})",
                raw.salinity, raw.oxygen, raw.temperature,
                static_cast<unsigned long long>(raw.timestamp),
                filtered.salinity, filtered.oxygen, filtered.temperature,
                static_cast<unsigned long long>(filtered.timestamp));
        }

        if (written <= 0 || static_cast<size_t>(written) >= JSON_BUF_SIZE) {
            return;
        }

        std::lock_guard<std::mutex> lock(mutex_);
        std::string payload(json_buf_, static_cast<size_t>(written));
        for (auto* conn : connections_) {
            conn->send_text(payload);
        }
    }

    DataFilter filter_;
    std::set<crow::websocket::connection*> connections_;
    std::mutex mutex_;
    std::thread sensor_thread_;

    std::mt19937 gen_;
    std::normal_distribution<> noise_dist_;
    std::uniform_real_distribution<> bubble_dist_;
    std::uniform_real_distribution<> event_dist_;

    DataFilter::SensorData raw_data_;

    char json_buf_[JSON_BUF_SIZE];

    volatile bool running_;
    volatile double base_salinity_;
    volatile double base_oxygen_;

    volatile double raw_salinity_hist_;
    volatile double raw_oxygen_hist_;
    volatile double raw_temp_hist_;
    volatile double filtered_salinity_hist_;
    volatile double filtered_oxygen_hist_;
    volatile double filtered_temp_hist_;

    bool oxygen_dropping_;
    int drop_timer_;
    bool alarm_active_;
    bool alarm_sent_;
};

int main() {
    crow::SimpleApp app;
    SeafoodMonitor monitor;

    CROW_ROUTE(app, "/")([](){
        return "Seafood Pool Monitor Server";
    });

    CROW_WEBSOCKET_ROUTE(app, "/ws")
        .onopen([&](crow::websocket::connection& conn){
            monitor.add_connection(&conn);
        })
        .onclose([&](crow::websocket::connection& conn, const std::string& reason){
            monitor.remove_connection(&conn);
        })
        .onmessage([&](crow::websocket::connection& conn,
                      const std::string& data, bool is_binary){
        });

    CROW_ROUTE(app, "/health")([](){
        crow::json::wvalue res;
        res["status"] = "ok";
        return res;
    });

    monitor.start_sensor_simulation();

    app.port(8080).multithreaded().run();

    monitor.stop();

    return 0;
}
