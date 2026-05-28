cmake_minimum_required(VERSION 3.14)
project(seafood_monitor)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(Threads REQUIRED)

include(FetchContent)

FetchContent_Declare(
    crow
    GIT_REPOSITORY https://github.com/CrowCpp/Crow.git
    GIT_TAG v1.2.0
)
FetchContent_MakeAvailable(crow)

add_executable(seafood_monitor
    src/main.cpp
    src/data_filter.cpp
)

target_include_directories(seafood_monitor PRIVATE include)

target_link_libraries(seafood_monitor
    PRIVATE
    Crow::Crow
    Threads::Threads
)
